-- ============================================================================
--  Initial schema.  Design rules:
--   * store the minimum: no real names, e-mails, phone numbers, birth dates,
--     IP addresses or user agents anywhere in this database;
--   * the login username is private (never shown); the public identity is a
--     generated handle + avatar in `profiles`;
--   * chats are ephemeral: deleted for real after inactivity;
--   * evidence for moderation is COPIED into separate tables before deletion;
--   * message bodies, snapshots and notes are encrypted by the application
--     (AES-256-GCM) — a database dump alone does not reveal conversations.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE age_bracket        AS ENUM ('under18', 'adult');
CREATE TYPE account_status     AS ENUM ('active', 'suspended', 'banned');
CREATE TYPE support_style      AS ENUM ('listen', 'advice');
CREATE TYPE match_mode         AS ENUM ('random', 'topic', 'volunteer');
CREATE TYPE chat_status        AS ENUM ('active', 'ended');
CREATE TYPE chat_end_reason    AS ENUM ('left', 'blocked', 'moderation', 'account_deleted', 'expired');
CREATE TYPE volunteer_status   AS ENUM ('probation', 'active', 'suspended', 'revoked');
CREATE TYPE application_status AS ENUM ('training', 'awaiting_review', 'approved', 'rejected');
CREATE TYPE case_status        AS ENUM ('open', 'closed');
CREATE TYPE case_kind          AS ENUM ('chat', 'probation');
CREATE TYPE admin_role         AS ENUM ('moderator', 'admin');

-- ───────────────────────────────────────────────────────────── accounts ────
-- Private account data. Bans, reports and blocks hang off users.id, so
-- rerolling the public handle never resets them.
CREATE TABLE users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username         citext NOT NULL UNIQUE,          -- login only, never shown to anyone
  password_hash    text NOT NULL,                   -- argon2id
  recovery_hash    text,                            -- argon2id of the one-time recovery code
  age_bracket      age_bracket NOT NULL,            -- chosen once at signup; decides the matching pool
  status           account_status NOT NULL DEFAULT 'active',
  suspended_until  timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Defence in depth: the age bracket can only change inside an admin action
-- that explicitly sets `app.admin_bracket_change = on` for its transaction.
CREATE FUNCTION guard_age_bracket() RETURNS trigger AS $$
BEGIN
  IF NEW.age_bracket IS DISTINCT FROM OLD.age_bracket
     AND coalesce(current_setting('app.admin_bracket_change', true), '') <> 'on' THEN
    RAISE EXCEPTION 'age_bracket can only be changed by an admin';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER users_age_bracket_guard
  BEFORE UPDATE OF age_bracket ON users
  FOR EACH ROW EXECUTE FUNCTION guard_age_bracket();

-- Public, anonymous face of an account (1:1). No bio, no free text.
CREATE TABLE profiles (
  user_id       uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  handle        text NOT NULL UNIQUE,               -- e.g. QuietFox4821 (generated)
  avatar_color  text NOT NULL,
  avatar_shape  text NOT NULL,
  can_help      text[] NOT NULL DEFAULT '{}',       -- topic slugs from a fixed list
  needs_help    text[] NOT NULL DEFAULT '{}',
  style         support_style NOT NULL DEFAULT 'listen',
  setup_done    boolean NOT NULL DEFAULT false,
  helped_count  integer NOT NULL DEFAULT 0,         -- trust signals, aggregated only:
  rating_sum    integer NOT NULL DEFAULT 0,         -- no record of who rated whom survives
  rating_count  integer NOT NULL DEFAULT 0,         -- the chat
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash  bytea PRIMARY KEY,                    -- sha256 of the cookie value
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);

-- "Never match these two again."
CREATE TABLE blocks (
  blocker_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX blocks_blocked_idx ON blocks(blocked_id);

-- Messages from moderators to a user (warning, suspension, badge changes …).
CREATE TABLE user_notices (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL,
  until       timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  seen_at     timestamptz
);
CREATE INDEX user_notices_unseen_idx ON user_notices(user_id) WHERE seen_at IS NULL;

-- ───────────────────────────────────────────────────────────── admins ──────
CREATE TABLE admins (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username         citext NOT NULL UNIQUE,
  password_hash    text NOT NULL,
  totp_secret_enc  text NOT NULL,                   -- two-factor secret, encrypted
  last_totp_step   bigint,                          -- a code can only be used once
  role             admin_role NOT NULL DEFAULT 'moderator',
  disabled_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_sessions (
  token_hash  bytea PRIMARY KEY,
  admin_id    uuid NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);

-- Every admin action and every time an admin opens chat content. Append-only.
CREATE TABLE admin_audit_log (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id     uuid REFERENCES admins(id),
  admin_name   text NOT NULL,
  action       text NOT NULL,
  target_type  text,
  target_id    text,
  details      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_log_created_idx ON admin_audit_log(id DESC);

CREATE FUNCTION audit_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_log is append-only';
END $$ LANGUAGE plpgsql;

CREATE TRIGGER admin_audit_log_append_only
  BEFORE UPDATE OR DELETE ON admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();

-- ───────────────────────────────────────────────────────────── volunteers ──
CREATE TABLE volunteer_applications (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status             application_status NOT NULL DEFAULT 'training',
  modules_completed  text[] NOT NULL DEFAULT '{}',
  quiz_attempts      integer NOT NULL DEFAULT 0,
  quiz_best_score    integer,
  quiz_passed_at     timestamptz,
  last_attempt_at    timestamptz,
  decided_by         uuid REFERENCES admins(id),
  decided_at         timestamptz,
  decision_note      text,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX volunteer_applications_one_open
  ON volunteer_applications(user_id) WHERE status IN ('training', 'awaiting_review');

-- Certified volunteers. The badge shows while status is probation or active.
CREATE TABLE volunteers (
  user_id              uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status               volunteer_status NOT NULL DEFAULT 'probation',
  probation_remaining  integer NOT NULL,            -- chats left before probation ends
  daily_cap_minutes    integer NOT NULL,
  approved_by          uuid REFERENCES admins(id),
  approved_at          timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE volunteer_usage (
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day      date NOT NULL,
  seconds  integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

-- Verified real-world identity of volunteers. Separate schema, readable only
-- through admin-only code paths. Content is encrypted with its own key, and
-- the link to the account is a keyed hash: without IDENTITY_HMAC_KEY a
-- database reader cannot tell which account an identity belongs to.
-- In production, also restrict this schema to a dedicated database role.
CREATE SCHEMA restricted;

CREATE TABLE restricted.volunteer_identities (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_hmac  bytea NOT NULL UNIQUE,              -- HMAC-SHA256(IDENTITY_HMAC_KEY, users.id)
  identity_enc  text NOT NULL,                      -- AES-256-GCM(IDENTITY_ENCRYPTION_KEY, JSON)
  verified_by   uuid NOT NULL REFERENCES public.admins(id),
  verified_at   timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────────────────────────────────────────── chats ───────
-- One-on-one, text only. Deleted (DELETE, not hidden) after inactivity.
CREATE TABLE chats (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode              match_mode NOT NULL,
  involves_minor    boolean NOT NULL,               -- strict filtering; never shown in the UI
  volunteer_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  review_required   boolean NOT NULL DEFAULT false, -- volunteer on probation: snapshot for review
  status            chat_status NOT NULL DEFAULT 'active',
  end_reason        chat_end_reason,
  ended_by          uuid,
  crisis_by         uuid,                           -- who wrote a crisis message (keeps the banner up)
  created_at        timestamptz NOT NULL DEFAULT now(),
  last_activity_at  timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL,           -- last_activity_at + inactivity window
  expiry_warned_at  timestamptz,
  ended_at          timestamptz
);
CREATE INDEX chats_expires_idx ON chats(expires_at);

CREATE TABLE chat_participants (
  chat_id      uuid NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  left_at      timestamptz,
  rated_at     timestamptz,
  reported_at  timestamptz,
  PRIMARY KEY (chat_id, user_id)
);
CREATE INDEX chat_participants_user_idx ON chat_participants(user_id);

-- AGE POOLS, enforced by the database itself (the matcher enforces it too):
--   * chats are strictly one-on-one;
--   * a chat may mix an under-18 user and an adult ONLY if that adult is the
--     chat's volunteer AND currently holds a valid Trained Volunteer badge.
CREATE FUNCTION enforce_age_pools() RETURNS trigger AS $$
DECLARE
  chat_volunteer uuid;
  n_people       integer;
  n_minors       integer;
  n_adults       integer;
BEGIN
  SELECT volunteer_id INTO chat_volunteer FROM chats WHERE id = NEW.chat_id;

  SELECT count(*),
         count(*) FILTER (WHERE u.age_bracket = 'under18'),
         count(*) FILTER (WHERE u.age_bracket = 'adult')
    INTO n_people, n_minors, n_adults
    FROM chat_participants cp JOIN users u ON u.id = cp.user_id
   WHERE cp.chat_id = NEW.chat_id;

  IF n_people > 2 THEN
    RAISE EXCEPTION 'chats are one-on-one';
  END IF;

  IF n_minors > 0 AND n_adults > 0 THEN
    IF chat_volunteer IS NULL
       OR EXISTS (SELECT 1 FROM chat_participants cp JOIN users u ON u.id = cp.user_id
                   WHERE cp.chat_id = NEW.chat_id AND u.age_bracket = 'adult' AND cp.user_id <> chat_volunteer)
       OR NOT EXISTS (SELECT 1 FROM volunteers v
                       WHERE v.user_id = chat_volunteer AND v.status IN ('probation', 'active')) THEN
      RAISE EXCEPTION 'age pool violation: only a certified Trained Volunteer may chat with an under-18 user';
    END IF;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER chat_participants_age_pools
  AFTER INSERT ON chat_participants
  FOR EACH ROW EXECUTE FUNCTION enforce_age_pools();

CREATE TABLE messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  chat_id     uuid NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  sender_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  body_enc    text NOT NULL,                        -- AES-256-GCM
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_chat_idx ON messages(chat_id, id);

-- ───────────────────────────────────────────────────────────── moderation ──
-- A case outlives the chat it is about: chat_id is deliberately NOT a
-- foreign key. Reports and auto-flags copy the conversation into
-- moderation_snapshots BEFORE the chat can be deleted.
CREATE TABLE moderation_cases (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind                case_kind NOT NULL DEFAULT 'chat',
  chat_id             uuid,
  subject_user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  involves_minor      boolean NOT NULL DEFAULT false,
  against_volunteer   boolean NOT NULL DEFAULT false,
  priority            integer NOT NULL DEFAULT 0,
  reasons             text[] NOT NULL DEFAULT '{}',
  status              case_status NOT NULL DEFAULT 'open',
  resolution          text,
  snapshot_purged_at  timestamptz,
  retain_until        timestamptz NOT NULL,         -- hard limit for keeping the copy
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  closed_at           timestamptz,
  closed_by           uuid REFERENCES admins(id)
);
CREATE UNIQUE INDEX moderation_cases_one_open_per_chat
  ON moderation_cases(chat_id, kind) WHERE status = 'open' AND chat_id IS NOT NULL;
CREATE INDEX moderation_cases_queue_idx ON moderation_cases(status, priority DESC, created_at);

-- Each report / automatic flag that fed a case.
CREATE TABLE case_events (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id       uuid NOT NULL REFERENCES moderation_cases(id) ON DELETE CASCADE,
  source        text NOT NULL,                      -- report | auto | probation | system
  reason        text NOT NULL,
  reporter_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  reported_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  evidence_enc  text,                               -- blocked message or reporter note (encrypted)
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX case_events_case_idx ON case_events(case_id);
CREATE INDEX case_events_reports_idx ON case_events(reported_id, created_at) WHERE source = 'report';

-- The evidence copy. Deleted when the case closes or retain_until passes.
CREATE TABLE moderation_snapshots (
  case_id         uuid PRIMARY KEY REFERENCES moderation_cases(id) ON DELETE CASCADE,
  captured_at     timestamptz NOT NULL DEFAULT now(),
  participants    jsonb NOT NULL,                   -- handles / brackets / volunteer flag at capture time
  transcript_enc  text NOT NULL                     -- AES-256-GCM JSON
);

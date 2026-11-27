-- ============================================================================
--  No age groups; three one-on-one conversation modes.
--
--   talk   ("I need to be heard")         role talker   ↔ listener
--   listen ("I want to listen to someone") role listener ↔ talker
--   mutual ("Free conversation")           role mutual   ↔ mutual
--
--  A chat is `support` (one talker + one listener) or `mutual` (two mutual).
--  Chats are ephemeral, so existing ones (in the old modes) are deleted.
-- ============================================================================

DELETE FROM chats;

-- Age groups are gone everywhere.
DROP TRIGGER chat_participants_age_pools ON chat_participants;
DROP FUNCTION enforce_age_pools();
DROP TRIGGER users_age_bracket_guard ON users;
DROP FUNCTION guard_age_bracket();
ALTER TABLE users DROP COLUMN age_bracket;
ALTER TABLE chats DROP COLUMN involves_minor;
ALTER TABLE moderation_cases DROP COLUMN involves_minor;
DROP TYPE age_bracket;

-- New chat kinds and per-person roles.
ALTER TABLE chats ALTER COLUMN mode TYPE text;
DROP TYPE match_mode;
ALTER TABLE chats RENAME COLUMN mode TO kind;
ALTER TABLE chats ADD CONSTRAINT chats_kind_check CHECK (kind IN ('support', 'mutual'));

CREATE TYPE chat_role AS ENUM ('talker', 'listener', 'mutual');
ALTER TABLE chat_participants ADD COLUMN role chat_role NOT NULL;

-- STRICTLY ONE-ON-ONE, enforced by the database:
--   * never more than two people in a chat;
--   * a support chat is exactly one talker + one listener;
--   * a mutual chat is exactly two mutual participants.
CREATE FUNCTION enforce_one_on_one() RETURNS trigger AS $$
DECLARE
  chat_kind  text;
  n_people   integer;
  n_talker   integer;
  n_listener integer;
  n_mutual   integer;
BEGIN
  SELECT kind INTO chat_kind FROM chats WHERE id = NEW.chat_id;
  SELECT count(*),
         count(*) FILTER (WHERE role = 'talker'),
         count(*) FILTER (WHERE role = 'listener'),
         count(*) FILTER (WHERE role = 'mutual')
    INTO n_people, n_talker, n_listener, n_mutual
    FROM chat_participants WHERE chat_id = NEW.chat_id;

  IF n_people > 2 THEN
    RAISE EXCEPTION 'chats are strictly one-on-one';
  END IF;
  IF chat_kind = 'support' AND (n_mutual > 0 OR n_talker > 1 OR n_listener > 1) THEN
    RAISE EXCEPTION 'a support chat is one talker and one listener';
  END IF;
  IF chat_kind = 'mutual' AND (n_talker > 0 OR n_listener > 0) THEN
    RAISE EXCEPTION 'a mutual chat has two mutual participants';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER chat_participants_one_on_one
  AFTER INSERT ON chat_participants
  FOR EACH ROW EXECUTE FUNCTION enforce_one_on_one();

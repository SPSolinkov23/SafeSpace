-- ============================================================================
--  IP bans
--
--  An account banned for many reports or many banned words is banned together
--  with the IP addresses it used recently, so it can't come back with a new
--  anonymous identity. Until a moderator lifts the ban.
--
--  No IP address and no account id is stored here:
--    ip_hash       HMAC(server key, IP)   (IPv6: the /64 network)
--    subject_hmac  HMAC(server key, account id), only to lift the bans of one account
--  Without the server key, neither can be turned back into an IP or an account.
--  Lifting a ban deletes its rows.
-- ============================================================================

CREATE TABLE ip_bans (
  ip_hash       bytea PRIMARY KEY,
  subject_hmac  bytea NOT NULL,
  reason        text NOT NULL CHECK (reason IN ('reports', 'abuse', 'moderator')),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ip_bans_subject_idx ON ip_bans(subject_hmac);

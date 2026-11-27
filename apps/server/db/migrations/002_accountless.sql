-- ============================================================================
--  No accounts: people start chatting without a username or password.
--  Identity = an anonymous `users` row reached through a session cookie.
--  Optionally a person can create an ACCESS KEY (shown once, only its hash is
--  stored) to restore the same identity on another device. Trained Volunteers
--  must have one, because their verified badge has to survive a cleared browser.
-- ============================================================================

ALTER TABLE users DROP COLUMN username;
ALTER TABLE users DROP COLUMN password_hash;
ALTER TABLE users DROP COLUMN recovery_hash;
ALTER TABLE users ADD COLUMN access_key_hash bytea UNIQUE;  -- sha256 of the normalised key

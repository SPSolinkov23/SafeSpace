-- ============================================================================
--  No daily limit for volunteers
--
--  Volunteers used to have a daily cap on listening time (daily_cap_minutes),
--  counted in volunteer_usage. The cap is gone, so both are dropped.
-- ============================================================================

ALTER TABLE volunteers DROP COLUMN IF EXISTS daily_cap_minutes;
DROP TABLE IF EXISTS volunteer_usage;

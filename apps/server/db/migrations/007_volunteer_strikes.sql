-- ============================================================================
--  Volunteer strikes
--
--  Every time the Trained Volunteer badge is removed counts as a strike
--  (see apps/server/src/volunteers/strikes.ts):
--    1st: wait VOLUNTEER_STRIKE1_WAIT_DAYS (7), then pass a new quiz
--    2nd: wait VOLUNTEER_STRIKE2_WAIT_DAYS (30), then pass a harder quiz
--    3rd: out of the volunteer programme for good (VOLUNTEER_MAX_STRIKES)
--
--  Badges removed before this migration count as a first strike, dated from
--  when they were removed.
-- ============================================================================

ALTER TABLE volunteers
  ADD COLUMN strikes        smallint NOT NULL DEFAULT 0 CHECK (strikes >= 0),
  ADD COLUMN last_strike_at timestamptz;

UPDATE volunteers SET strikes = 1, last_strike_at = updated_at WHERE status = 'revoked';

-- Which quiz an application takes: the course quiz, or a retake after a strike.
ALTER TABLE volunteer_applications
  ADD COLUMN quiz text NOT NULL DEFAULT 'standard' CHECK (quiz IN ('standard', 'retake', 'hard'));

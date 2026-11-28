-- ============================================================================
--  Volunteer ratings
--
--  Ratings a person receives while acting as the volunteer in a chat, kept
--  apart from their general profile rating. Aggregates only, like the profile
--  rating: no row links the rater to the volunteer.
--
--  After VOLUNTEER_MIN_RATINGS ratings (default 5), an average below
--  VOLUNTEER_MIN_AVERAGE_RATING (default 3) removes the badge automatically.
-- ============================================================================

ALTER TABLE volunteers
  ADD COLUMN rating_sum   integer NOT NULL DEFAULT 0,
  ADD COLUMN rating_count integer NOT NULL DEFAULT 0;

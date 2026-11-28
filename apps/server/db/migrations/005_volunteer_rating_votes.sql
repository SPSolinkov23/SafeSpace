-- ============================================================================
--  One vote per person per volunteer
--
--  A person can rate the same volunteer in several chats, but only their most
--  recent rating counts: a new rating replaces the old one. The rater is never
--  stored: each row is keyed by an HMAC of (rater, volunteer) made with a
--  server-side key, so it shows only that "someone rated this volunteer".
--
--  volunteers.rating_sum / rating_count stay as a cached total of these rows.
--  Totals recorded before this migration (no per-person rows) are kept until
--  the volunteer's next rating, which recalculates them from the votes.
-- ============================================================================

CREATE TABLE volunteer_rating_votes (
  pair_hmac     bytea PRIMARY KEY,
  volunteer_id  uuid NOT NULL REFERENCES volunteers(user_id) ON DELETE CASCADE,
  score         smallint NOT NULL CHECK (score BETWEEN 1 AND 5),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX volunteer_rating_votes_volunteer_idx ON volunteer_rating_votes(volunteer_id);

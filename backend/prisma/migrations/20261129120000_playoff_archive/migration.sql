-- A season's play-off frozen when the season is archived (its games are deleted then).
ALTER TABLE "playoff_series" ADD COLUMN "archive" JSONB;

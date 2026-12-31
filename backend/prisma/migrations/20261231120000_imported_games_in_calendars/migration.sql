-- Until now the schedule import left its games out of the teams' calendars.
-- Puts in the upcoming ones that are missing, for both teams, just as
-- services/teamEvents/mirror.ts does for every other game. Past games stay out:
-- there is nothing left to turn up to. Dates are stored in UTC.
INSERT INTO "team_events" ("id", "type", "title", "starts_at", "location", "team_id", "game_id", "created_at", "updated_at")
SELECT gen_random_uuid()::text, 'MATCH', home."name" || ' - ' || away."name", g."date", g."location", side."team_id", g."id", now() AT TIME ZONE 'UTC', now() AT TIME ZONE 'UTC'
FROM "games" g
JOIN "teams" home ON home."id" = g."home_team_id"
JOIN "teams" away ON away."id" = g."away_team_id"
CROSS JOIN LATERAL (VALUES (g."home_team_id"), (g."away_team_id")) AS side("team_id")
WHERE g."status" = 'SCHEDULED' AND g."date" > now() AT TIME ZONE 'UTC'
ON CONFLICT ("team_id", "game_id") DO NOTHING;

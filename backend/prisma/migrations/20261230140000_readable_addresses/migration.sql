-- Public addresses of leagues, seasons, teams and tournaments. Filled by the
-- app when it starts (services/addresses/sync.ts); until then ids are used.
ALTER TABLE "leagues" ADD COLUMN "path" TEXT;
ALTER TABLE "seasons" ADD COLUMN "path" TEXT;
ALTER TABLE "teams" ADD COLUMN "path" TEXT;
ALTER TABLE "tournament_series" ADD COLUMN "path" TEXT;
ALTER TABLE "tournaments" ADD COLUMN "path" TEXT;

-- CreateEnum
CREATE TYPE "AddressKind" AS ENUM ('LEAGUE', 'SEASON', 'TEAM', 'SERIES', 'TOURNAMENT');

-- CreateTable
CREATE TABLE "addresses" (
    "id" TEXT NOT NULL,
    "kind" "AddressKind" NOT NULL,
    "parent_id" TEXT NOT NULL DEFAULT '',
    "slug" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "addresses_kind_parent_id_slug_key" ON "addresses"("kind", "parent_id", "slug");

-- CreateIndex
CREATE INDEX "addresses_kind_target_id_idx" ON "addresses"("kind", "target_id");

-- Players and games are addressed by the first 8 characters of their id. The
-- index finds them and makes sure no two ever share them. Prisma's schema
-- cannot describe an index on an expression, so it lives only here.
CREATE UNIQUE INDEX "players_code_key" ON "players"(left("id", 8));
CREATE UNIQUE INDEX "games_code_key" ON "games"(left("id", 8));
CREATE UNIQUE INDEX "tournament_games_code_key" ON "tournament_games"(left("id", 8));

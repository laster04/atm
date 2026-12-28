-- Per-match payments on an answer, and what a team keeps about a player for
-- itself: the personal answering link and how the player pays.
CREATE TYPE "PlayerPaymentType" AS ENUM ('PER_MATCH', 'LONG_TERM');

ALTER TABLE "attendances" ADD COLUMN "per_match" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "paid_at" TIMESTAMP(3);

CREATE TABLE "player_private" (
    "player_id" TEXT NOT NULL,
    "link_token" TEXT,
    "link_last_used_at" TIMESTAMP(3),
    "payment_type" "PlayerPaymentType",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "player_private_pkey" PRIMARY KEY ("player_id")
);

CREATE UNIQUE INDEX "player_private_link_token_key" ON "player_private"("link_token");

ALTER TABLE "player_private" ADD CONSTRAINT "player_private_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "PredictionScope" AS ENUM ('CATALOG', 'PRIVATE_LEAGUE', 'RIVALRY');

-- CreateEnum
CREATE TYPE "PredictionOptionKey" AS ENUM ('HOME', 'DRAW', 'AWAY', 'YES', 'NO', 'CUSTOM');

-- CreateEnum
CREATE TYPE "RivalryStatus" AS ENUM ('PENDING', 'ACTIVE', 'RESOLVED', 'DECLINED');

-- CreateEnum
CREATE TYPE "CompetitionSlug" AS ENUM ('PREMIER_LEAGUE', 'LA_LIGA');

-- CreateTable
CREATE TABLE "competitions" (
    "id" UUID NOT NULL,
    "external_id" INTEGER,
    "slug" "CompetitionSlug" NOT NULL,
    "name" TEXT NOT NULL,
    "country_code" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "competitions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "competitions_external_id_key" ON "competitions"("external_id");
CREATE UNIQUE INDEX "competitions_slug_key" ON "competitions"("slug");

-- CreateTable
CREATE TABLE "seasons" (
    "id" UUID NOT NULL,
    "external_id" INTEGER NOT NULL,
    "competition_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seasons_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "seasons_external_id_key" ON "seasons"("external_id");
CREATE UNIQUE INDEX "seasons_competition_id_external_id_key" ON "seasons"("competition_id", "external_id");
CREATE INDEX "seasons_competition_id_is_current_idx" ON "seasons"("competition_id", "is_current");

-- CreateTable
CREATE TABLE "clubs" (
    "id" UUID NOT NULL,
    "external_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "short_name" TEXT NOT NULL,
    "country_code" TEXT NOT NULL,
    "badge_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clubs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "clubs_external_id_key" ON "clubs"("external_id");

-- CreateTable
CREATE TABLE "competition_clubs" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "club_id" UUID NOT NULL,

    CONSTRAINT "competition_clubs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "competition_clubs_season_id_club_id_key" ON "competition_clubs"("season_id", "club_id");
CREATE INDEX "competition_clubs_club_id_idx" ON "competition_clubs"("club_id");

-- CreateTable
CREATE TABLE "players" (
    "id" UUID NOT NULL,
    "external_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "short_name" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "nationality" TEXT NOT NULL DEFAULT '',
    "date_of_birth" DATE,
    "photo_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "players_external_id_key" ON "players"("external_id");

-- CreateTable
CREATE TABLE "club_players" (
    "id" UUID NOT NULL,
    "club_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "jersey_number" INTEGER,
    "availability" TEXT NOT NULL DEFAULT 'available',
    "injury_type" TEXT NOT NULL DEFAULT '',
    "injury_expected_return" DATE,
    "last_played_at" TIMESTAMP(3),
    "apps_365d" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "club_players_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "club_players_club_id_player_id_season_id_key" ON "club_players"("club_id", "player_id", "season_id");
CREATE INDEX "club_players_player_id_idx" ON "club_players"("player_id");
CREATE INDEX "club_players_season_id_idx" ON "club_players"("season_id");

-- CreateTable
CREATE TABLE "prediction_options" (
    "id" UUID NOT NULL,
    "prediction_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "key" "PredictionOptionKey" NOT NULL DEFAULT 'CUSTOM',
    "club_id" UUID,
    "player_id" UUID,

    CONSTRAINT "prediction_options_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "prediction_options_prediction_id_label_key" ON "prediction_options"("prediction_id", "label");
CREATE INDEX "prediction_options_prediction_id_sort_order_idx" ON "prediction_options"("prediction_id", "sort_order");

-- Seed the two MVP competitions so existing matchweeks can be attached.
INSERT INTO "competitions" ("id", "external_id", "slug", "name", "country_code", "created_at", "updated_at")
VALUES
  ('11111111-1111-4111-8111-111111111111', NULL, 'PREMIER_LEAGUE', 'Premier League', 'EN', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('22222222-2222-4222-8222-222222222222', NULL, 'LA_LIGA', 'La Liga', 'ES', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Create a legacy season per distinct matchweek.season string, attached to Premier League.
INSERT INTO "seasons" ("id", "external_id", "competition_id", "name", "year", "is_current", "created_at", "updated_at")
SELECT
  gen_random_uuid(),
  CASE
    WHEN mw.season ~ '^[0-9]+$' THEN mw.season::INTEGER
    ELSE -1 * (ROW_NUMBER() OVER (ORDER BY mw.season))::INTEGER
  END,
  '11111111-1111-4111-8111-111111111111',
  mw.season,
  2026,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "season" FROM "matchweeks") mw
ON CONFLICT ("external_id") DO NOTHING;

INSERT INTO "seasons" ("id", "external_id", "competition_id", "name", "year", "is_current", "created_at", "updated_at")
SELECT gen_random_uuid(), -100, '11111111-1111-4111-8111-111111111111', 'legacy', 2026, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "seasons");

ALTER TABLE "matchweeks" ADD COLUMN "competition_id" UUID;
ALTER TABLE "matchweeks" ADD COLUMN "season_id" UUID;

UPDATE "matchweeks" mw
SET
  "competition_id" = '11111111-1111-4111-8111-111111111111',
  "season_id" = s.id
FROM "seasons" s
WHERE s."competition_id" = '11111111-1111-4111-8111-111111111111'
  AND s."name" = mw."season";

UPDATE "matchweeks"
SET
  "competition_id" = COALESCE("competition_id", '11111111-1111-4111-8111-111111111111'),
  "season_id" = COALESCE("season_id", (SELECT id FROM "seasons" ORDER BY "created_at" ASC LIMIT 1));

ALTER TABLE "matchweeks" ALTER COLUMN "competition_id" SET NOT NULL;
ALTER TABLE "matchweeks" ALTER COLUMN "season_id" SET NOT NULL;

DROP INDEX IF EXISTS "matchweeks_season_week_number_key";

ALTER TABLE "matches" ADD COLUMN "home_club_id" UUID;
ALTER TABLE "matches" ADD COLUMN "away_club_id" UUID;

ALTER TABLE "predictions" ADD COLUMN "scope" "PredictionScope" NOT NULL DEFAULT 'CATALOG';
ALTER TABLE "predictions" ADD COLUMN "correct_option_id" UUID;

UPDATE "predictions" SET "scope" = 'PRIVATE_LEAGUE' WHERE "league_id" IS NOT NULL;
UPDATE "predictions" SET "scope" = 'RIVALRY' WHERE "id" IN (SELECT "prediction_id" FROM "rivalries") AND "league_id" IS NULL;

ALTER TABLE "user_predictions" ADD COLUMN "selected_option_id" UUID;

ALTER TABLE "rivalries" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "rivalries"
  ALTER COLUMN "status" TYPE "RivalryStatus"
  USING (
    CASE
      WHEN "status" IN ('PENDING', 'ACTIVE', 'RESOLVED', 'DECLINED') THEN "status"::"RivalryStatus"
      ELSE 'PENDING'::"RivalryStatus"
    END
  );
ALTER TABLE "rivalries" ALTER COLUMN "status" SET DEFAULT 'PENDING';

INSERT INTO "prediction_options" ("id", "prediction_id", "label", "sort_order", "key")
SELECT
  gen_random_uuid(),
  p.id,
  opt.label,
  (opt.ordinality - 1)::INTEGER,
  CASE
    WHEN lower(opt.label) = 'draw' THEN 'DRAW'::"PredictionOptionKey"
    WHEN lower(opt.label) = 'yes' THEN 'YES'::"PredictionOptionKey"
    WHEN lower(opt.label) = 'no' THEN 'NO'::"PredictionOptionKey"
    ELSE 'CUSTOM'::"PredictionOptionKey"
  END
FROM "predictions" p
CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(p.options, '[]'::jsonb)) WITH ORDINALITY AS opt(label, ordinality)
ON CONFLICT ("prediction_id", "label") DO NOTHING;

UPDATE "user_predictions" up
SET "selected_option_id" = po.id
FROM "prediction_options" po
WHERE po."prediction_id" = up."prediction_id"
  AND po."label" = up."selected_option";

UPDATE "predictions" p
SET "correct_option_id" = po.id
FROM "prediction_options" po
WHERE po."prediction_id" = p.id
  AND p."correct_option" IS NOT NULL
  AND po."label" = p."correct_option";

CREATE UNIQUE INDEX "matchweeks_season_id_week_number_key" ON "matchweeks"("season_id", "week_number");
CREATE INDEX "matchweeks_competition_id_status_idx" ON "matchweeks"("competition_id", "status");
CREATE INDEX "matches_home_club_id_idx" ON "matches"("home_club_id");
CREATE INDEX "matches_away_club_id_idx" ON "matches"("away_club_id");
CREATE INDEX "predictions_scope_matchweek_id_idx" ON "predictions"("scope", "matchweek_id");
CREATE INDEX "user_predictions_selected_option_id_idx" ON "user_predictions"("selected_option_id");

ALTER TABLE "seasons" ADD CONSTRAINT "seasons_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "competition_clubs" ADD CONSTRAINT "competition_clubs_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "competition_clubs" ADD CONSTRAINT "competition_clubs_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "club_players" ADD CONSTRAINT "club_players_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "club_players" ADD CONSTRAINT "club_players_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "club_players" ADD CONSTRAINT "club_players_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "matchweeks" ADD CONSTRAINT "matchweeks_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "matchweeks" ADD CONSTRAINT "matchweeks_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "matches" ADD CONSTRAINT "matches_home_club_id_fkey" FOREIGN KEY ("home_club_id") REFERENCES "clubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "matches" ADD CONSTRAINT "matches_away_club_id_fkey" FOREIGN KEY ("away_club_id") REFERENCES "clubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "prediction_options" ADD CONSTRAINT "prediction_options_prediction_id_fkey" FOREIGN KEY ("prediction_id") REFERENCES "predictions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "prediction_options" ADD CONSTRAINT "prediction_options_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "prediction_options" ADD CONSTRAINT "prediction_options_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_correct_option_id_fkey" FOREIGN KEY ("correct_option_id") REFERENCES "prediction_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_predictions" ADD CONSTRAINT "user_predictions_selected_option_id_fkey" FOREIGN KEY ("selected_option_id") REFERENCES "prediction_options"("id") ON DELETE SET NULL ON UPDATE CASCADE;

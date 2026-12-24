# Onside Backend

NestJS API for Onside. Football competitions (`Competition`) are Premier League and La Liga. Private social groups stay on `League`.

## Prerequisites

- Node.js 20+
- pnpm 9+
- Docker (PostgreSQL and Redis)

## Getting started

```bash
cp apps/api/.env.example apps/api/.env
# Fill Firebase, JWT, and SPORTS_API_KEY
docker compose up -d
pnpm install
pnpm --filter @onside/api prisma:generate
pnpm --filter @onside/api exec prisma migrate deploy
pnpm --filter @onside/api db:seed
pnpm --filter @onside/api start:dev
```

Swagger is available at `http://localhost:3000/docs` in non-production environments.

## Catalog

Current-season Premier League and La Liga clubs and first-team players are synced from Bzzoiro:

1. Resolve competitions from `GET /api/v2/leagues/?country=England|Spain`
2. Resolve the live season from `GET /api/v2/leagues/{id}/season/`
3. Pull clubs with `GET /api/v2/teams/?league_id=&season_id=&gender=M`
4. Pull first-team squads with `GET /api/v2/teams/{id}/squad/?played_within_days=90`
5. Pull fixtures with `GET /api/v2/events/?league_id=&season_id=`

`db:seed` creates demo users, then runs the same catalog sync used by the fixture cron when `SPORTS_API_KEY` is set.

## Picks

Submit picks with option UUIDs:

```json
{
  "matchweekId": "...",
  "picks": [{ "predictionId": "...", "selectedOptionId": "..." }]
}
```

`GET /api/v1/fixtures/current` returns `{ competitions: [{ competition, matchweek }] }` so clients can tab Premier League and La Liga.

## Tests

```bash
pnpm --filter @onside/api test
pnpm --filter @onside/api test:e2e
```

Unit tests mock Prisma and the sports client. E2E tests run against local Postgres database `onside_test` and never call Bzzoiro.

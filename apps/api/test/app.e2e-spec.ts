import { INestApplication, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createHmac } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { SportsApiClient } from '../src/infra/sports-api/sports-api.client';
import { TransformResponseInterceptor } from '../src/common/interceptors/transform-response.interceptor';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { PrismaErrorFilter } from '../src/common/filters/prisma-error.filter';

describe('Onside feature e2e', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let baseUrl: string;
  const sign = (user: { id: string; username: string }, secret: string) => {
    const header = Buffer.from(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
    ).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(
      JSON.stringify({
        sub: user.id,
        username: user.username,
        ver: 0,
        iat: now,
        exp: now + 7 * 24 * 60 * 60,
      }),
    ).toString('base64url');
    const signature = createHmac('sha256', secret)
      .update(`${header}.${payload}`)
      .digest('base64url');
    return `${header}.${payload}.${signature}`;
  };

  const suffix = Date.now().toString(36);
  let userA: { id: string; token: string };
  let userB: { id: string; token: string };
  let outsider: { id: string; token: string };
  let competitionId: string;
  let matchweekId: string;
  let predictionId: string;
  let homeOptionId: string;
  let awayOptionId: string;

  async function api(
    method: string,
    path: string,
    token?: string,
    body?: unknown,
  ) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    const json = text ? JSON.parse(text) : null;
    return { status: response.status, body: json };
  }

  beforeAll(async () => {
    prisma = new PrismaClient();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(SportsApiClient)
      .useValue({
        getLeagues: jest.fn(),
        getCurrentSeason: jest.fn(),
        getTeams: jest.fn(),
        getSquad: jest.fn(),
        getAllEvents: jest.fn(),
        getEvents: jest.fn(),
        getEventsInRange: jest.fn(),
        getLiveEvents: jest.fn(),
        getFixtureChanges: jest.fn(),
        getEvent: jest.fn(),
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new PrismaErrorFilter(), new AllExceptionsFilter());
    app.useGlobalInterceptors(new TransformResponseInterceptor());
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    const jwtSecret = app.get(ConfigService).getOrThrow<string>('jwt.secret');
    const a = await prisma.user.create({
      data: {
        firebaseUid: `e2e-a-${suffix}`,
        email: `e2e-a-${suffix}@example.com`,
        username: `e2ea${suffix}`.slice(0, 20),
        displayName: 'E2E A',
      },
    });
    const b = await prisma.user.create({
      data: {
        firebaseUid: `e2e-b-${suffix}`,
        email: `e2e-b-${suffix}@example.com`,
        username: `e2eb${suffix}`.slice(0, 20),
        displayName: 'E2E B',
      },
    });
    const c = await prisma.user.create({
      data: {
        firebaseUid: `e2e-c-${suffix}`,
        email: `e2e-c-${suffix}@example.com`,
        username: `e2ec${suffix}`.slice(0, 20),
        displayName: 'E2E C',
      },
    });

    userA = { id: a.id, token: sign(a, jwtSecret) };
    userB = { id: b.id, token: sign(b, jwtSecret) };
    outsider = { id: c.id, token: sign(c, jwtSecret) };

    const competition = await prisma.competition.upsert({
      where: { slug: 'PREMIER_LEAGUE' },
      update: {},
      create: {
        slug: 'PREMIER_LEAGUE',
        name: 'Premier League',
        countryCode: 'EN',
      },
    });
    competitionId = competition.id;
    await prisma.competition.upsert({
      where: { slug: 'LA_LIGA' },
      update: {},
      create: { slug: 'LA_LIGA', name: 'La Liga', countryCode: 'ES' },
    });
    await prisma.season.updateMany({
      where: { competitionId, isCurrent: true },
      data: { isCurrent: false },
    });

    const season = await prisma.season.upsert({
      where: { externalId: 900000 + (Date.now() % 10000) },
      update: { isCurrent: true, competitionId },
      create: {
        externalId: 900000 + (Date.now() % 10000),
        competitionId,
        name: `e2e-${suffix}`,
        year: 2026,
        isCurrent: true,
      },
    });

    const home = await prisma.club.create({
      data: {
        externalId: 800000 + (Date.now() % 10000),
        name: `Home ${suffix}`,
        shortName: 'HOM',
        countryCode: 'EN',
      },
    });
    const away = await prisma.club.create({
      data: {
        externalId: 810000 + (Date.now() % 10000),
        name: `Away ${suffix}`,
        shortName: 'AWY',
        countryCode: 'EN',
      },
    });
    await prisma.competitionClub.create({
      data: { seasonId: season.id, clubId: home.id },
    });

    const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const matchweek = await prisma.matchweek.create({
      data: {
        competitionId,
        seasonId: season.id,
        season: season.name,
        weekNumber: 99,
        deadline,
        status: 'UPCOMING',
      },
    });
    matchweekId = matchweek.id;

    const match = await prisma.match.create({
      data: {
        externalId: 700000 + (Date.now() % 10000),
        matchweekId,
        homeClubId: home.id,
        awayClubId: away.id,
        homeTeam: home.name,
        awayTeam: away.name,
        kickoff: new Date(deadline.getTime() + 60 * 60 * 1000),
      },
    });

    const prediction = await prisma.prediction.create({
      data: {
        matchweekId,
        matchId: match.id,
        scope: 'CATALOG',
        category: 'MATCHWEEK',
        question: `Who wins ${home.name} vs ${away.name}?`,
        options: [home.name, 'Draw', away.name],
        resolutionType: 'AUTO_FIXTURE_RESULT',
        deadline,
        optionRows: {
          create: [
            { label: home.name, sortOrder: 0, key: 'HOME', clubId: home.id },
            { label: 'Draw', sortOrder: 1, key: 'DRAW' },
            { label: away.name, sortOrder: 2, key: 'AWAY', clubId: away.id },
          ],
        },
      },
      include: { optionRows: { orderBy: { sortOrder: 'asc' } } },
    });
    predictionId = prediction.id;
    homeOptionId = prediction.optionRows[0].id;
    awayOptionId = prediction.optionRows[2].id;

    await prisma.prediction.create({
      data: {
        matchweekId,
        scope: 'RIVALRY',
        category: 'GOALSCORERS',
        question: 'Hidden rivalry card',
        options: ['Yes', 'No'],
        resolutionType: 'MANUAL',
        deadline,
        optionRows: {
          create: [
            { label: 'Yes', sortOrder: 0, key: 'YES' },
            { label: 'No', sortOrder: 1, key: 'NO' },
          ],
        },
      },
    });
  });

  afterAll(async () => {
    await app?.close();
    await prisma.$disconnect();
  });

  it('returns the current user profile from /auth/me', async () => {
    const res = await api('GET', '/api/v1/auth/me', userA.token);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toContain('@example.com');
    expect(res.body.data.username).toBeTruthy();
  });

  it('lists competitions and current-season clubs', async () => {
    const competitions = await api('GET', '/api/v1/competitions', userA.token);
    expect(competitions.status).toBe(200);
    expect(competitions.body.data.length).toBeGreaterThanOrEqual(2);

    const clubs = await api(
      'GET',
      `/api/v1/clubs?competitionId=${competitionId}`,
      userA.token,
    );
    expect(clubs.status).toBe(200);
    expect(Array.isArray(clubs.body.data)).toBe(true);
    expect(clubs.body.data.length).toBeGreaterThan(0);
  });

  it('returns fixtures split by competition and hides rivalry cards', async () => {
    const current = await api('GET', '/api/v1/fixtures/current', userA.token);
    expect(current.status).toBe(200);
    expect(Array.isArray(current.body.data.competitions)).toBe(true);
    const slugs = current.body.data.competitions.map(
      (row: any) => row.competition.slug,
    );
    expect(slugs).toEqual(['PREMIER_LEAGUE', 'LA_LIGA']);

    const res = await api(
      'GET',
      `/api/v1/fixtures/matchweek/${matchweekId}`,
      userA.token,
    );
    expect(res.status).toBe(200);
    const questions = res.body.data.matchweek.predictions.map(
      (p: any) => p.question,
    );
    expect(questions).not.toContain('Hidden rivalry card');
    const catalog = res.body.data.matchweek.predictions.find(
      (p: any) => p.id === predictionId,
    );
    expect(catalog).toBeTruthy();
    expect(catalog.options[0].id).toBe(homeOptionId);
  });

  it('submits a pick by option id', async () => {
    const res = await api('POST', '/api/v1/predictions', userA.token, {
      matchweekId,
      picks: [{ predictionId, selectedOptionId: homeOptionId }],
    });
    expect(res.status).toBe(200);
    expect(res.body.data.submittedCount).toBe(1);
  });

  it('clones a catalog card into a rivalry and stores the accept pick', async () => {
    const created = await api('POST', '/api/v1/rivalries', userA.token, {
      opponentId: userB.id,
      statement: 'Who wins this match?',
      category: 'MATCHWEEK',
      predictionId,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.predictionId).not.toBe(predictionId);
    expect(created.body.data.prediction.scope).toBe('RIVALRY');

    const clonedOption = created.body.data.prediction.options.find(
      (option: any) => option.key === 'AWAY',
    );
    const accepted = await api(
      'PUT',
      `/api/v1/rivalries/${created.body.data.id}/accept`,
      userB.token,
      { selectedOptionId: clonedOption.id },
    );
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.status).toBe('ACTIVE');
  });

  it('lets a league owner resolve a MANUAL card and scopes the leaderboard', async () => {
    const leagueRes = await api('POST', '/api/v1/leagues', userA.token, {
      name: `E2E ${suffix}`,
    });
    expect(leagueRes.status).toBe(201);
    const leagueId = leagueRes.body.data.id;
    const inviteCode = leagueRes.body.data.inviteCode;

    const joined = await api('POST', '/api/v1/leagues/join', userB.token, { inviteCode });
    expect(joined.status).toBe(201);

    const created = await api(
      'POST',
      `/api/v1/leagues/${leagueId}/predictions`,
      userA.token,
      {
        matchweekId,
        category: 'TEAMS',
        question: 'Who wins this private league card?',
        options: ['Yes', 'No'],
        deadline: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
        resolutionType: 'MANUAL',
        pointsValue: 15,
      },
    );
    expect(created.status).toBe(201);
    const optionId = created.body.data.options[0].id;

    await api('POST', '/api/v1/predictions', userA.token, {
      matchweekId,
      picks: [{ predictionId: created.body.data.id, selectedOptionId: optionId }],
    });

    const forbidden = await api(
      'GET',
      `/api/v1/leagues/${leagueId}/leaderboard`,
      outsider.token,
    );
    expect(forbidden.status).toBe(403);

    const resolved = await api(
      'POST',
      `/api/v1/leagues/${leagueId}/predictions/${created.body.data.id}/resolve`,
      userA.token,
      { correctOptionId: optionId },
    );
    expect(resolved.status).toBe(201);

    const board = await api(
      'GET',
      `/api/v1/leagues/${leagueId}/leaderboard`,
      userA.token,
    );
    expect(board.status).toBe(200);
    const row = board.body.data.find((entry: any) => entry.userId === userA.id);
    expect(row.totalPoints).toBe(15);
  });
});

import { SyncCatalogUseCase } from './sync-catalog.use-case';
import { createPrismaMock } from '../../../testing/prisma-mock';

describe('SyncCatalogUseCase', () => {
  const prisma = createPrismaMock();
  const sportsApi = {
    getLeagues: jest.fn(),
    getCurrentSeason: jest.fn(),
    getTeams: jest.fn(),
    getSquad: jest.fn(),
    getAllEvents: jest.fn(),
  };
  const useCase = new SyncCatalogUseCase(prisma as any, sportsApi as any);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.competition.findUnique.mockResolvedValue(null);
    prisma.competition.upsert.mockImplementation(async ({ create }: any) => ({
      id: `comp-${create.slug}`,
      ...create,
    }));
    prisma.season.updateMany.mockResolvedValue({ count: 0 });
    prisma.season.upsert.mockImplementation(async ({ create }: any) => ({
      id: `season-${create.externalId}`,
      ...create,
    }));
    prisma.club.upsert.mockImplementation(async ({ create, where }: any) => ({
      id: `club-${where.externalId}`,
      name: create.name,
      ...create,
    }));
    prisma.competitionClub.upsert.mockResolvedValue({});
    prisma.player.upsert.mockImplementation(async ({ create, where }: any) => ({
      id: `player-${where.externalId}`,
      ...create,
    }));
    prisma.clubPlayer.upsert.mockResolvedValue({});
    prisma.matchweek.upsert.mockResolvedValue({ id: 'mw-1' });
    prisma.match.upsert.mockImplementation(async ({ create }: any) => ({
      id: `match-${create.externalId}`,
      ...create,
    }));
    prisma.prediction.findFirst.mockResolvedValue(null);
    prisma.prediction.create.mockResolvedValue({ id: 'pred-1' });
    prisma.predictionOption.createMany.mockResolvedValue({ count: 3 });
    prisma.matchweek.findMany.mockResolvedValue([]);
  });

  it('resolves current season clubs only and writes option ids on default cards', async () => {
    sportsApi.getLeagues.mockImplementation(async (country: string) => {
      if (country === 'England') {
        return [
          { id: 99, name: 'Championship' },
          { id: 1, name: 'Premier League' },
        ];
      }
      return [{ id: 2, name: 'La Liga' }];
    });
    sportsApi.getCurrentSeason.mockImplementation(async (leagueId: number) => ({
      id: leagueId === 1 ? 100 : 200,
      name: '2026/27',
      year: 2026,
    }));
    sportsApi.getTeams.mockImplementation(async ({ leagueId }: { leagueId: number }) => {
      if (leagueId === 1) {
        return [
          { id: 10, name: 'Arsenal', short_name: 'ARS' },
          { id: 11, name: 'Chelsea', short_name: 'CHE' },
        ];
      }
      return [{ id: 20, name: 'Barcelona', short_name: 'BAR' }];
    });
    sportsApi.getSquad.mockResolvedValue({
      players: [{ id: 50, name: 'Saka', short_name: 'Saka', position: 'F' }],
    });
    sportsApi.getAllEvents.mockImplementation(async ({ leagueId }: { leagueId: number }) => {
      if (leagueId !== 1) return [];
      return [
        {
          id: 500,
          home: { id: 10, name: 'Arsenal' },
          away: { id: 11, name: 'Chelsea' },
          kickoff_at: '2026-12-26T15:00:00.000Z',
          status: 'upcoming',
          score: { home: null, away: null },
          round_number: 18,
          season_id: 100,
        },
      ];
    });
    // Live Bzzoiro payloads use home_team_id / event_date; the client normalizes those
    // before the sync use-case sees them.

    const result = await useCase.execute();

    expect(sportsApi.getLeagues).toHaveBeenCalledWith('England');
    expect(sportsApi.getLeagues).toHaveBeenCalledWith('Spain');
    expect(sportsApi.getCurrentSeason).toHaveBeenCalledWith(1);
    expect(sportsApi.getTeams).toHaveBeenCalledWith({ leagueId: 1, seasonId: 100 });
    expect(sportsApi.getSquad).toHaveBeenCalledWith(10, 90);
    expect(prisma.predictionOption.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ key: 'HOME', clubId: 'club-10' }),
          expect.objectContaining({ key: 'DRAW' }),
          expect.objectContaining({ key: 'AWAY', clubId: 'club-11' }),
        ]),
      }),
    );
    expect(result.matches).toBeGreaterThan(0);
  });
});

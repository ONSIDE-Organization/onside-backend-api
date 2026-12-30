import { AdminConsoleService } from './admin-console.service';
import { createPrismaMock } from '../../../testing/prisma-mock';

describe('AdminConsoleService', () => {
  const prisma = createPrismaMock();
  const service = new AdminConsoleService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('filters users by search and active status', async () => {
    prisma.$transaction.mockResolvedValue([
      [
        {
          id: 'u1',
          displayName: 'Ada Mensah',
          email: 'ada@onside.app',
          username: 'ada',
          deletedAt: null,
          createdAt: new Date('2026-01-12'),
        },
      ],
      1,
    ]);

    const result = await service.listUsers({
      page: 1,
      pageSize: 20,
      q: 'ada',
      status: 'active',
    });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          OR: expect.any(Array),
        }),
      }),
    );
    expect(result.total).toBe(1);
    expect(result.items[0].handle).toBe('ada');
  });

  it('scores current matchweeks and falls back to the next upcoming week', async () => {
    prisma.user.count.mockResolvedValue(4);
    prisma.matchweek.count.mockResolvedValue(40);
    prisma.rivalry.count.mockResolvedValue(0);
    prisma.league.count.mockResolvedValue(1);
    prisma.prediction.count.mockResolvedValue(1);
    prisma.userPrediction.findMany.mockResolvedValue([]);
    prisma.jobRun.findFirst.mockResolvedValue(null);
    prisma.competition.findMany.mockResolvedValue([
      { id: 'll', slug: 'LA_LIGA' },
      { id: 'pl', slug: 'PREMIER_LEAGUE' },
    ]);
    prisma.matchweek.findFirst.mockImplementation(async ({ where }: { where: { competitionId: string; status: string } }) => {
      if (where.competitionId === 'pl' && where.status === 'LIVE') return null;
      if (where.competitionId === 'pl' && where.status === 'LOCKED') {
        return {
          weekNumber: 18,
          status: 'LOCKED',
          competition: { name: 'Premier League' },
          predictions: [{ status: 'RESOLVED' }, { status: 'LOCKED' }],
        };
      }
      if (where.competitionId === 'll' && where.status === 'LIVE') return null;
      if (where.competitionId === 'll' && where.status === 'LOCKED') return null;
      if (where.competitionId === 'll' && where.status === 'UPCOMING') {
        return {
          weekNumber: 18,
          status: 'UPCOMING',
          competition: { name: 'La Liga' },
          predictions: [{ status: 'OPEN' }, { status: 'OPEN' }, { status: 'VOID' }],
        };
      }
      return null;
    });

    const overview = await service.overview();

    expect(overview.scoring).toEqual([
      {
        week: 'Premier League MW 18',
        competition: 'Premier League',
        weekNumber: 18,
        status: 'LOCKED',
        scored: 50,
        resolved: 1,
        waiting: 1,
        voided: 0,
        total: 2,
      },
      {
        week: 'La Liga MW 18',
        competition: 'La Liga',
        weekNumber: 18,
        status: 'UPCOMING',
        scored: 0,
        resolved: 0,
        waiting: 2,
        voided: 1,
        total: 3,
      },
    ]);
  });
});

import { GetLeaderboardUseCase } from './get-leaderboard.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('GetLeaderboardUseCase', () => {
  const prisma = createPrismaMock();
  const useCase = new GetLeaderboardUseCase(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('rejects non-members', async () => {
    prisma.league.findUnique.mockResolvedValue({ id: 'lg-1' });
    prisma.leagueMember.findUnique.mockResolvedValue(null);
    try {
      await useCase.execute('outsider', 'lg-1');
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('NOT_LEAGUE_MEMBER');
    }
  });

  it('counts only this private league scored cards', async () => {
    prisma.league.findUnique.mockResolvedValue({ id: 'lg-1' });
    prisma.leagueMember.findUnique.mockResolvedValue({ id: 'mem-1' });
    prisma.leagueMember.findMany.mockResolvedValue([
      {
        userId: 'u1',
        user: { id: 'u1', username: 'a', displayName: 'A', avatarUrl: null },
      },
    ]);
    prisma.userPrediction.findMany.mockResolvedValue([
      { userId: 'u1', isCorrect: true, pointsAwarded: 20 },
    ]);

    const rows = await useCase.execute('u1', 'lg-1');
    expect(prisma.userPrediction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          prediction: expect.objectContaining({
            leagueId: 'lg-1',
            scope: 'PRIVATE_LEAGUE',
          }),
        }),
      }),
    );
    expect(rows[0].totalPoints).toBe(20);
  });
});

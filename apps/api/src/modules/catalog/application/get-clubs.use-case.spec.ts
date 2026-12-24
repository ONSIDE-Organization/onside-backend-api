import { GetClubsUseCase } from './get-clubs.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('GetClubsUseCase', () => {
  const prisma = createPrismaMock();
  const useCase = new GetClubsUseCase(prisma as any);

  it('returns current-season clubs for a competition', async () => {
    prisma.season.findFirst.mockResolvedValue({ id: 'season-1' });
    prisma.competitionClub.findMany.mockResolvedValue([
      {
        seasonId: 'season-1',
        club: { id: 'club-1', name: 'Arsenal' },
        season: { competition: { id: 'comp-1', slug: 'PREMIER_LEAGUE', name: 'Premier League' } },
      },
    ]);

    const clubs = await useCase.execute('comp-1');
    expect(clubs[0].name).toBe('Arsenal');
    expect(prisma.competitionClub.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { seasonId: 'season-1' } }),
    );
  });

  it('404s when the competition has no current season', async () => {
    prisma.season.findFirst.mockResolvedValue(null);
    try {
      await useCase.execute('missing');
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('COMPETITION_SEASON_NOT_FOUND');
    }
  });
});

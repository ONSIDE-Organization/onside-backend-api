import { GetCurrentFixturesUseCase } from './get-current-fixtures.use-case';
import { createPrismaMock } from '../../../testing/prisma-mock';

describe('GetCurrentFixturesUseCase', () => {
  const prisma = createPrismaMock();
  const useCase = new GetCurrentFixturesUseCase(prisma as any);

  it('returns a competitions array for Predict tabs', async () => {
    prisma.competition.findMany.mockResolvedValue([
      { id: 'c2', slug: 'LA_LIGA', name: 'La Liga', countryCode: 'ES' },
      { id: 'c1', slug: 'PREMIER_LEAGUE', name: 'Premier League', countryCode: 'EN' },
    ]);
    prisma.matchweek.findFirst.mockResolvedValue(null);

    const payload = await useCase.execute();
    expect(payload.competitions).toHaveLength(2);
    expect(payload.competitions.map((row) => row.competition.slug)).toEqual([
      'PREMIER_LEAGUE',
      'LA_LIGA',
    ]);
    expect(prisma.matchweek.findFirst).toHaveBeenCalled();
  });
});

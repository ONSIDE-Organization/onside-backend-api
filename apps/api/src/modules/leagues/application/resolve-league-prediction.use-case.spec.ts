import { ResolveLeaguePredictionUseCase } from './resolve-league-prediction.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('ResolveLeaguePredictionUseCase', () => {
  const prisma = createPrismaMock();
  const scoring = { resolveManual: jest.fn() };
  const useCase = new ResolveLeaguePredictionUseCase(prisma as any, scoring as any);

  beforeEach(() => jest.clearAllMocks());

  it('rejects non-owners', async () => {
    prisma.league.findUnique.mockResolvedValue({ id: 'lg-1', ownerId: 'owner' });
    try {
      await useCase.execute('member', 'lg-1', 'pred-1', 'opt-1');
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('NOT_LEAGUE_OWNER');
    }
  });
});

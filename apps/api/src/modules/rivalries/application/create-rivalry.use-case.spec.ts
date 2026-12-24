import { CreateRivalryUseCase } from './create-rivalry.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('CreateRivalryUseCase', () => {
  const prisma = createPrismaMock();
  const useCase = new CreateRivalryUseCase(prisma as any);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));
  });

  it('clones a catalog prediction into a rivalry-scoped card', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'opp', deletedAt: null });
    prisma.matchweek.findFirst.mockResolvedValue({
      id: 'mw-1',
      deadline: new Date('2026-12-30'),
    });
    prisma.prediction.findUnique.mockResolvedValue({
      id: 'catalog-1',
      scope: 'CATALOG',
      matchweekId: 'mw-1',
      matchId: 'match-1',
      category: 'MATCHWEEK',
      question: 'Who wins?',
      resolutionType: 'AUTO_FIXTURE_RESULT',
      resolutionConfig: {},
      deadline: new Date('2026-12-30'),
      pointsValue: 10,
      optionRows: [
        { id: 'o1', label: 'Arsenal', key: 'HOME', clubId: 'c1', playerId: null, sortOrder: 0 },
        { id: 'o2', label: 'Draw', key: 'DRAW', clubId: null, playerId: null, sortOrder: 1 },
        { id: 'o3', label: 'Chelsea', key: 'AWAY', clubId: 'c2', playerId: null, sortOrder: 2 },
      ],
    });
    prisma.prediction.create.mockResolvedValue({ id: 'rivalry-pred' });
    prisma.predictionOption.createMany.mockResolvedValue({ count: 3 });
    prisma.userPrediction.findUnique.mockResolvedValue(null);
    prisma.rivalry.create.mockResolvedValue({
      id: 'riv-1',
      prediction: {
        id: 'rivalry-pred',
        optionRows: [],
        scope: 'RIVALRY',
        question: 'Who wins?',
      },
    });

    await useCase.execute('creator', {
      opponentId: 'opp',
      statement: 'Who wins Arsenal vs Chelsea?',
      category: 'MATCHWEEK',
      predictionId: 'catalog-1',
    });

    expect(prisma.prediction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ scope: 'RIVALRY' }),
      }),
    );
    expect(prisma.rivalry.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ predictionId: 'rivalry-pred' }),
      }),
    );
  });

  it('creates custom Yes/No cards as rivalry scope', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'opp', deletedAt: null });
    prisma.matchweek.findFirst.mockResolvedValue({
      id: 'mw-1',
      deadline: new Date('2026-12-30'),
    });
    prisma.prediction.create.mockResolvedValue({ id: 'custom-1' });
    prisma.predictionOption.createMany.mockResolvedValue({ count: 2 });
    prisma.rivalry.create.mockResolvedValue({
      id: 'riv-2',
      prediction: { id: 'custom-1', optionRows: [], scope: 'RIVALRY' },
    });

    await useCase.execute('creator', {
      opponentId: 'opp',
      statement: 'Will Haaland score?',
      category: 'GOALSCORERS',
    });

    expect(prisma.prediction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          scope: 'RIVALRY',
          options: ['Yes', 'No'],
        }),
      }),
    );
  });

  it('rejects a missing opponent', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    try {
      await useCase.execute('creator', {
        opponentId: 'missing',
        statement: 'Will Haaland score?',
        category: 'GOALSCORERS',
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('OPPONENT_NOT_FOUND');
    }
  });
});

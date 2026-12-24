import { ScorePredictionsUseCase } from './score-predictions.use-case';
import { createPrismaMock } from '../../../testing/prisma-mock';

describe('ScorePredictionsUseCase', () => {
  const prisma = createPrismaMock();
  const resolveRivalry = { execute: jest.fn() };
  const useCase = new ScorePredictionsUseCase(prisma as any, resolveRivalry as any);

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => unknown) => fn(prisma));
  });

  it('scores LOCKED predictions by option key', async () => {
    prisma.match.findUnique.mockResolvedValue({
      id: 'match-1',
      status: 'FINISHED',
      result: 'HOME',
    });
    prisma.prediction.findMany.mockResolvedValue([
      {
        id: 'pred-1',
        status: 'LOCKED',
        resolutionType: 'AUTO_FIXTURE_RESULT',
        resolutionConfig: { resultToOptionKey: { HOME: 'HOME', DRAW: 'DRAW', AWAY: 'AWAY' } },
        pointsValue: 10,
        optionRows: [
          { id: 'opt-home', key: 'HOME', label: 'Arsenal' },
          { id: 'opt-draw', key: 'DRAW', label: 'Draw' },
          { id: 'opt-away', key: 'AWAY', label: 'Chelsea' },
        ],
        userPicks: [
          { id: 'pick-1', selectedOptionId: 'opt-home', selectedOption: 'Arsenal' },
          { id: 'pick-2', selectedOptionId: 'opt-away', selectedOption: 'Chelsea' },
        ],
      },
    ]);
    prisma.prediction.update.mockResolvedValue({});
    prisma.userPrediction.update.mockResolvedValue({});

    const scored = await useCase.executeForMatch('match-1');
    expect(scored).toBe(1);
    expect(prisma.prediction.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'RESOLVED',
          correctOptionId: 'opt-home',
        }),
      }),
    );
    expect(prisma.userPrediction.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pick-1' },
        data: { isCorrect: true, pointsAwarded: 10 },
      }),
    );
    expect(prisma.userPrediction.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pick-2' },
        data: { isCorrect: false, pointsAwarded: 0 },
      }),
    );
  });
});

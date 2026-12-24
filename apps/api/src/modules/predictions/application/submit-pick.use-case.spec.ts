import { BadRequestException } from '@nestjs/common';
import { SubmitPicksUseCase } from './submit-pick.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('SubmitPicksUseCase', () => {
  const prisma = createPrismaMock();
  const useCase = new SubmitPicksUseCase(prisma as any);
  const now = new Date('2026-12-24T12:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (ops: unknown) => {
      if (Array.isArray(ops)) return Promise.all(ops);
      return (ops as (tx: unknown) => unknown)(prisma);
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const matchweek = {
    id: '11111111-1111-4111-8111-111111111111',
    deadline: new Date('2026-12-25T12:00:00.000Z'),
  };
  const optionId = '22222222-2222-4222-8222-222222222222';
  const predictionId = '33333333-3333-4333-8333-333333333333';

  function openPrediction() {
    return {
      id: predictionId,
      matchweekId: matchweek.id,
      question: 'Who wins?',
      status: 'OPEN',
      deadline: matchweek.deadline,
      leagueId: null,
      scope: 'CATALOG',
      optionRows: [{ id: optionId, label: 'Arsenal' }],
      rivalries: [],
    };
  }

  it('rejects duplicate prediction ids', async () => {
    prisma.matchweek.findUnique.mockResolvedValue(matchweek);
    await expect(
      useCase.execute('user-1', {
        matchweekId: matchweek.id,
        picks: [
          { predictionId, selectedOptionId: optionId },
          { predictionId, selectedOptionId: optionId },
        ],
      }),
    ).rejects.toMatchObject({});
    try {
      await useCase.execute('user-1', {
        matchweekId: matchweek.id,
        picks: [
          { predictionId, selectedOptionId: optionId },
          { predictionId, selectedOptionId: optionId },
        ],
      });
    } catch (error) {
      expect(exceptionCode(error)).toBe('DUPLICATE_PREDICTION');
    }
  });

  it('rejects an option that does not belong to the prediction', async () => {
    prisma.matchweek.findUnique.mockResolvedValue(matchweek);
    prisma.prediction.findMany.mockResolvedValue([openPrediction()]);
    try {
      await useCase.execute('user-1', {
        matchweekId: matchweek.id,
        picks: [{ predictionId, selectedOptionId: '44444444-4444-4444-8444-444444444444' }],
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect(exceptionCode(error)).toBe('INVALID_OPTION');
    }
  });

  it('stores selectedOptionId and a label snapshot', async () => {
    prisma.matchweek.findUnique.mockResolvedValue(matchweek);
    prisma.prediction.findMany.mockResolvedValue([openPrediction()]);
    prisma.userPrediction.upsert.mockResolvedValue({ id: 'pick-1' });

    const result = await useCase.execute('user-1', {
      matchweekId: matchweek.id,
      picks: [{ predictionId, selectedOptionId: optionId }],
    });

    expect(result.submittedCount).toBe(1);
    expect(prisma.userPrediction.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          selectedOptionId: optionId,
          selectedOption: 'Arsenal',
        }),
      }),
    );
  });

  it('rejects picks after the matchweek deadline', async () => {
    prisma.matchweek.findUnique.mockResolvedValue({
      ...matchweek,
      deadline: new Date('2026-12-24T11:00:00.000Z'),
    });
    try {
      await useCase.execute('user-1', {
        matchweekId: matchweek.id,
        picks: [{ predictionId, selectedOptionId: optionId }],
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('MATCHWEEK_LOCKED');
    }
  });
});

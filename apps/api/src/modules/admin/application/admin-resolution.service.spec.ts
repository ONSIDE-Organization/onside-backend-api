import { AdminResolutionService } from './admin-resolution.service';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('AdminResolutionService', () => {
  const prisma = createPrismaMock();
  const scoring = { resolveManual: jest.fn() };
  const service = new AdminResolutionService(prisma as any, scoring as any);

  beforeEach(() => jest.clearAllMocks());

  it('settles an open prediction', async () => {
    prisma.prediction.findUnique.mockResolvedValue({ id: 'p1', status: 'LOCKED' });
    scoring.resolveManual.mockResolvedValue({ success: true, predictionId: 'p1', correctOptionId: 'o1' });

    await expect(service.resolve('p1', 'o1')).resolves.toEqual({
      success: true,
      predictionId: 'p1',
      correctOptionId: 'o1',
    });
  });

  it('rejects settling an already resolved prediction', async () => {
    prisma.prediction.findUnique.mockResolvedValue({ id: 'p1', status: 'RESOLVED' });
    try {
      await service.voidPrediction('p1');
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('PREDICTION_ALREADY_SETTLED');
    }
  });

  it('voids an open prediction', async () => {
    prisma.prediction.findUnique.mockResolvedValue({ id: 'p1', status: 'OPEN' });
    prisma.prediction.update.mockResolvedValue({ id: 'p1', status: 'VOID' });
    await expect(service.voidPrediction('p1')).resolves.toEqual({
      success: true,
      predictionId: 'p1',
      status: 'VOID',
    });
  });
});

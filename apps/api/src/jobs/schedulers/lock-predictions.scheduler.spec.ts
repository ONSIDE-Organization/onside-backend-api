import { LockPredictionsUseCase } from '../../modules/predictions/application/lock-predictions.use-case';
import { createPrismaMock } from '../../testing/prisma-mock';

describe('LockPredictionsUseCase', () => {
  it('moves OPEN predictions past deadline to LOCKED', async () => {
    const prisma = createPrismaMock();
    prisma.prediction.updateMany.mockResolvedValue({ count: 2 });
    const useCase = new LockPredictionsUseCase(prisma as any);
    await expect(useCase.execute()).resolves.toBe(2);
    expect(prisma.prediction.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'OPEN' }),
        data: { status: 'LOCKED' },
      }),
    );
  });
});

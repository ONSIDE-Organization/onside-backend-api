import { AcceptRivalryUseCase } from './accept-rivalry.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('AcceptRivalryUseCase', () => {
  const prisma = createPrismaMock();
  const friendship = { createFriendship: jest.fn() };
  const useCase = new AcceptRivalryUseCase(prisma as any, friendship as any);
  const optionId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));
  });

  it('requires a selected option that belongs to the rivalry prediction', async () => {
    prisma.rivalry.findUnique.mockResolvedValue({
      id: 'riv-1',
      opponentId: 'opp',
      creatorId: 'creator',
      status: 'PENDING',
      predictionId: 'pred-1',
      prediction: { optionRows: [{ id: optionId, label: 'No' }] },
    });

    try {
      await useCase.execute('opp', 'riv-1', {
        selectedOptionId: '33333333-3333-4333-8333-333333333333',
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('INVALID_OPTION');
    }
  });

  it('stores the opponent pick and activates the rivalry', async () => {
    prisma.rivalry.findUnique.mockResolvedValue({
      id: 'riv-1',
      opponentId: 'opp',
      creatorId: 'creator',
      status: 'PENDING',
      predictionId: 'pred-1',
      prediction: { optionRows: [{ id: optionId, label: 'No' }] },
    });
    prisma.userPrediction.upsert.mockResolvedValue({});
    prisma.rivalry.update.mockResolvedValue({ id: 'riv-1', status: 'ACTIVE' });

    const result = await useCase.execute('opp', 'riv-1', { selectedOptionId: optionId });
    expect(result.status).toBe('ACTIVE');
    expect(prisma.userPrediction.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ selectedOptionId: optionId, selectedOption: 'No' }),
      }),
    );
  });
});

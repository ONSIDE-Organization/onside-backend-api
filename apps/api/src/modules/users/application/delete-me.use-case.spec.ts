import { DeleteMeUseCase } from './delete-me.use-case';
import { createPrismaMock } from '../../../testing/prisma-mock';

describe('DeleteMeUseCase', () => {
  it('anonymizes username and email', async () => {
    const prisma = createPrismaMock();
    prisma.user.update.mockResolvedValue({});
    const useCase = new DeleteMeUseCase(prisma as any);
    await useCase.execute('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'deleted-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee@deleted.local',
          displayName: 'Deleted user',
        }),
      }),
    );
  });
});

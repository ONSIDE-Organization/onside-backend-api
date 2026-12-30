import { AdminConsoleService } from './admin-console.service';
import { createPrismaMock } from '../../../testing/prisma-mock';

describe('AdminConsoleService', () => {
  const prisma = createPrismaMock();
  const service = new AdminConsoleService(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('filters users by search and active status', async () => {
    prisma.$transaction.mockResolvedValue([
      [
        {
          id: 'u1',
          displayName: 'Ada Mensah',
          email: 'ada@onside.app',
          username: 'ada',
          deletedAt: null,
          createdAt: new Date('2026-01-12'),
        },
      ],
      1,
    ]);

    const result = await service.listUsers({
      page: 1,
      pageSize: 20,
      q: 'ada',
      status: 'active',
    });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          OR: expect.any(Array),
        }),
      }),
    );
    expect(result.total).toBe(1);
    expect(result.items[0].handle).toBe('ada');
  });
});

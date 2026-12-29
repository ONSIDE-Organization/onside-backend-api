import { Prisma } from '@prisma/client';
import { CreateAdminUseCase } from './create-admin.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('CreateAdminUseCase', () => {
  const prisma = createPrismaMock();
  const useCase = new CreateAdminUseCase(prisma as any);

  beforeEach(() => jest.clearAllMocks());

  it('creates a regular admin', async () => {
    prisma.admin.create.mockResolvedValue({
      id: 'a2',
      email: 'ops@onside.app',
      name: 'Ops Admin',
      role: 'ADMIN',
      isActive: true,
      createdAt: new Date('2026-01-01'),
    });

    const result = await useCase.execute(
      { email: 'Ops@Onside.app', name: 'Ops Admin', password: 'password12' },
      'a1',
    );

    expect(prisma.admin.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'ops@onside.app',
          role: 'ADMIN',
        }),
      }),
    );
    expect(result.role).toBe('ADMIN');
  });

  it('rejects duplicate emails', async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
      code: 'P2002',
      clientVersion: 'test',
    });
    prisma.admin.create.mockRejectedValue(conflict);

    try {
      await useCase.execute(
        { email: 'ops@onside.app', name: 'Ops Admin', password: 'password12' },
        'a1',
      );
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('ADMIN_EMAIL_TAKEN');
    }
  });
});

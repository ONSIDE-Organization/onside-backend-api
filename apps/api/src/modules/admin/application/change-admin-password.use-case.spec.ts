jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { ChangeAdminPasswordUseCase } from './change-admin-password.use-case';
import { AdminLoginUseCase } from './admin-login.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';
import { hashPassword } from '../../../common/crypto/password-hasher';

describe('ChangeAdminPasswordUseCase', () => {
  const prisma = createPrismaMock();
  const login = { sign: jest.fn() };
  const useCase = new ChangeAdminPasswordUseCase(prisma as any, login as unknown as AdminLoginUseCase);

  beforeEach(() => jest.clearAllMocks());

  it('rejects a wrong current password', async () => {
    const passwordHash = await hashPassword('current-pass');
    prisma.admin.findUnique.mockResolvedValue({
      id: 'a1',
      isActive: true,
      passwordHash,
    });

    try {
      await useCase.execute('a1', {
        currentPassword: 'wrong-pass',
        newPassword: 'new-password',
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('INVALID_CREDENTIALS');
    }
  });

  it('rotates the session after a successful change', async () => {
    const passwordHash = await hashPassword('current-pass');
    prisma.admin.findUnique.mockResolvedValue({
      id: 'a1',
      isActive: true,
      passwordHash,
    });
    prisma.admin.update.mockResolvedValue({
      id: 'a1',
      role: 'SUPER_ADMIN',
      tokenVersion: 2,
    });
    login.sign.mockResolvedValue('fresh-token');

    const result = await useCase.execute('a1', {
      currentPassword: 'current-pass',
      newPassword: 'new-password',
    });

    expect(result.accessToken).toBe('fresh-token');
    expect(prisma.admin.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'a1' },
        data: expect.objectContaining({
          tokenVersion: { increment: 1 },
        }),
      }),
    );
  });
});

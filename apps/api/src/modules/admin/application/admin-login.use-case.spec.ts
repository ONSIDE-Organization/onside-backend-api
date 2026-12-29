jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { AdminLoginUseCase } from './admin-login.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';
import { hashPassword } from '../../../common/crypto/password-hasher';

describe('AdminLoginUseCase', () => {
  const prisma = createPrismaMock();
  const jwt = { signAsync: jest.fn() };
  const useCase = new AdminLoginUseCase(prisma as any, jwt as any);

  beforeEach(() => jest.clearAllMocks());

  it('rejects unknown admins with a generic error', async () => {
    prisma.admin.findUnique.mockResolvedValue(null);
    try {
      await useCase.execute('missing@example.com', 'password1');
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('INVALID_CREDENTIALS');
    }
  });

  it('returns a token for valid credentials', async () => {
    const passwordHash = await hashPassword('footypredict2026');
    prisma.admin.findUnique.mockResolvedValue({
      id: 'a1',
      email: 'onsidebginc@gmail.com',
      name: 'Onside Super Admin',
      role: 'SUPER_ADMIN',
      isActive: true,
      tokenVersion: 0,
      passwordHash,
      createdAt: new Date('2026-01-01'),
    });
    jwt.signAsync.mockResolvedValue('admin-token');

    const result = await useCase.execute('OnsideBgInc@gmail.com', 'footypredict2026');
    expect(result.accessToken).toBe('admin-token');
    expect(result.admin.email).toBe('onsidebginc@gmail.com');
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: 'a1',
      typ: 'admin',
      role: 'SUPER_ADMIN',
      ver: 0,
    });
  });
});

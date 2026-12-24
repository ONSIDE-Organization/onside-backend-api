jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));
jest.mock('../infra/firebase-token.verifier', () => ({
  FirebaseTokenVerifier: class FirebaseTokenVerifier {},
}));

import { LoginUseCase } from './login.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('LoginUseCase', () => {
  const prisma = createPrismaMock();
  const verifier = { verify: jest.fn() };
  const jwt = { signAsync: jest.fn() };
  const useCase = new LoginUseCase(verifier as any, prisma as any, jwt as any);

  beforeEach(() => jest.clearAllMocks());

  it('rejects deleted accounts', async () => {
    verifier.verify.mockResolvedValue({ uid: 'fb-1' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      deletedAt: new Date(),
    });
    try {
      await useCase.execute('token-token-token-token');
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('ACCOUNT_DELETED');
    }
  });
});

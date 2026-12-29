import { hashPassword, verifyPassword } from './password-hasher';

describe('password-hasher', () => {
  it('hashes and verifies a password', async () => {
    const hash = await hashPassword('footypredict2026');
    expect(hash.startsWith('scrypt$')).toBe(true);
    await expect(verifyPassword('footypredict2026', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', hash)).resolves.toBe(false);
  });
});

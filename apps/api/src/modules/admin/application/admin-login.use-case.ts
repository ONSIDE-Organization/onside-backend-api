import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { verifyPassword } from '../../../common/crypto/password-hasher';
import { toPublicAdmin } from './admin.mapper';

@Injectable()
export class AdminLoginUseCase {
  private readonly logger = new Logger(AdminLoginUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async execute(email: string, password: string) {
    const admin = await this.prisma.admin.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    const invalid = new UnauthorizedException({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.',
    });

    if (!admin || !admin.isActive) {
      throw invalid;
    }

    const matches = await verifyPassword(password, admin.passwordHash);
    if (!matches) {
      throw invalid;
    }

    const accessToken = await this.sign(admin.id, admin.role, admin.tokenVersion);
    this.logger.log({ msg: 'admin-logged-in', adminId: admin.id, role: admin.role });

    return { accessToken, admin: toPublicAdmin(admin) };
  }

  sign(adminId: string, role: string, tokenVersion: number) {
    return this.jwt.signAsync({
      sub: adminId,
      typ: 'admin',
      role,
      ver: tokenVersion,
    });
  }
}

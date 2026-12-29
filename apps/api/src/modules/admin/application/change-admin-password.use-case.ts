import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { hashPassword, verifyPassword } from '../../../common/crypto/password-hasher';
import { AdminLoginUseCase } from './admin-login.use-case';
import type { ChangeAdminPasswordDto } from '../api/dto/admin.dto';

@Injectable()
export class ChangeAdminPasswordUseCase {
  private readonly logger = new Logger(ChangeAdminPasswordUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly login: AdminLoginUseCase,
  ) {}

  async execute(adminId: string, dto: ChangeAdminPasswordDto) {
    const admin = await this.prisma.admin.findUnique({
      where: { id: adminId },
    });

    if (!admin || !admin.isActive) {
      throw new UnauthorizedException({
        status: 401,
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Account no longer exists',
      });
    }

    const matches = await verifyPassword(dto.currentPassword, admin.passwordHash);
    if (!matches) {
      throw new UnauthorizedException({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Current password is incorrect.',
      });
    }

    const passwordHash = await hashPassword(dto.newPassword);
    const updated = await this.prisma.admin.update({
      where: { id: admin.id },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    const accessToken = await this.login.sign(updated.id, updated.role, updated.tokenVersion);
    this.logger.log({ msg: 'admin-password-changed', adminId: updated.id });

    return { accessToken };
  }
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { toPublicAdmin } from './admin.mapper';

@Injectable()
export class GetAdminMeUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(adminId: string) {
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

    return toPublicAdmin(admin);
  }
}

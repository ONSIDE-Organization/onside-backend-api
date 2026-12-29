import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class AdminLogoutUseCase {
  private readonly logger = new Logger(AdminLogoutUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute(adminId: string): Promise<void> {
    await this.prisma.admin.update({
      where: { id: adminId },
      data: { tokenVersion: { increment: 1 } },
    });
    this.logger.log({ msg: 'admin-logged-out', adminId });
  }
}

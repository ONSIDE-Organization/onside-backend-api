import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class DeleteMeUseCase {
  private readonly logger = new Logger(DeleteMeUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        deletedAt: new Date(),
        tokenVersion: { increment: 1 },
        email: `deleted-${userId}@deleted.local`,
        username: `deleted_${userId.replace(/-/g, '').slice(0, 12)}`,
        displayName: 'Deleted user',
        avatarUrl: null,
      },
    });

    this.logger.log({ msg: 'user-deleted', userId });
  }
}

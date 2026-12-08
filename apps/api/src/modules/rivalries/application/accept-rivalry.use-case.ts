// /** TODO: Implement the accept rivalry use-case. */
// export class AcceptRivalryUseCase {}
import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { FriendshipService } from '../../friends/friendship.service';

@Injectable()
export class AcceptRivalryUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly friendshipService: FriendshipService
  ) {}

  async execute(userId: string, rivalryId: string) {
    const rivalry = await this.prisma.rivalry.findUnique({
      where: { id: rivalryId },
    });

    if (!rivalry) {
      throw new NotFoundException({
        status: 404,
        code: 'RIVALRY_NOT_FOUND',
        message: 'Rivalry not found',
      });
    }

    // Security check: Only the invited opponent can accept
    if (userId !== rivalry.opponentId) {
      throw new ForbiddenException({
        status: 403,
        code: 'NOT_OPPONENT',
        message: 'Only the invited opponent can accept this rivalry',
      });
    }

    // Business rule: Can only accept if PENDING
    if (rivalry.status !== 'PENDING') {
      throw new BadRequestException({
        status: 400,
        code: 'INVALID_RIVALRY_STATUS',
        message: `Cannot accept a rivalry that is currently ${rivalry.status}`,
      });
    }

    // return this.prisma.rivalry.update({
    //   where: { id: rivalryId },
    //   data: { status: 'ACTIVE' },
    // });


    
    // 1. Accept the rivalry
    const updated = await this.prisma.rivalry.update({
      where: { id: rivalryId },
      data: { status: 'ACTIVE' },
    });

    // 2. Create the friendship (side effect, not in transaction because it's idempotent)
    await this.friendshipService.createFriendship(rivalry.creatorId, rivalry.opponentId);

    return updated;
 
  }
}
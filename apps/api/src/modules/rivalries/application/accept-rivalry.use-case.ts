import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { FriendshipService } from '../../friends/friendship.service';
import { AcceptRivalryDto } from '../api/dto/accept-rivalry.dto';

@Injectable()
export class AcceptRivalryUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly friendshipService: FriendshipService,
  ) {}

  async execute(userId: string, rivalryId: string, dto: AcceptRivalryDto) {
    const rivalry = await this.prisma.rivalry.findUnique({
      where: { id: rivalryId },
      include: {
        prediction: { include: { optionRows: true } },
      },
    });

    if (!rivalry) {
      throw new NotFoundException({
        status: 404,
        code: 'RIVALRY_NOT_FOUND',
        message: 'Rivalry not found',
      });
    }

    if (userId !== rivalry.opponentId) {
      throw new ForbiddenException({
        status: 403,
        code: 'NOT_OPPONENT',
        message: 'Only the invited opponent can accept this rivalry',
      });
    }

    if (rivalry.status !== 'PENDING') {
      throw new BadRequestException({
        status: 400,
        code: 'INVALID_RIVALRY_STATUS',
        message: `Cannot accept a rivalry that is currently ${rivalry.status}`,
      });
    }

    const option = rivalry.prediction.optionRows.find(
      (row) => row.id === dto.selectedOptionId,
    );
    if (!option) {
      throw new BadRequestException({
        status: 400,
        code: 'INVALID_OPTION',
        message: 'Selected option does not belong to this rivalry prediction.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.userPrediction.upsert({
        where: {
          predictionId_userId: {
            predictionId: rivalry.predictionId,
            userId,
          },
        },
        update: {
          selectedOption: option.label,
          selectedOptionId: option.id,
          submittedAt: new Date(),
        },
        create: {
          predictionId: rivalry.predictionId,
          userId,
          selectedOption: option.label,
          selectedOptionId: option.id,
        },
      });

      return tx.rivalry.update({
        where: { id: rivalryId },
        data: { status: 'ACTIVE' },
      });
    });

    await this.friendshipService.createFriendship(rivalry.creatorId, rivalry.opponentId);

    return updated;
  }
}

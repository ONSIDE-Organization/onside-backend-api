import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { toPredictionView } from '../../predictions/prediction-view';

@Injectable()
export class GetRivalryDetailUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, rivalryId: string) {
    const rivalry = await this.prisma.rivalry.findUnique({
      where: { id: rivalryId },
      include: {
        prediction: { include: { optionRows: { orderBy: { sortOrder: 'asc' } } } },
        creator: {
          select: { id: true, username: true, displayName: true, avatarUrl: true },
        },
        opponent: {
          select: { id: true, username: true, displayName: true, avatarUrl: true },
        },
        winner: {
          select: { id: true, username: true, displayName: true },
        },
      },
    });

    if (!rivalry) {
      throw new NotFoundException({
        status: 404,
        code: 'RIVALRY_NOT_FOUND',
        message: 'Rivalry not found',
      });
    }

    if (userId !== rivalry.creatorId && userId !== rivalry.opponentId) {
      throw new ForbiddenException({
        status: 403,
        code: 'NOT_RIVALRY_PARTICIPANT',
        message: 'You are not a participant in this rivalry',
      });
    }

    const picks = await this.prisma.userPrediction.findMany({
      where: { predictionId: rivalry.predictionId },
      select: {
        userId: true,
        selectedOption: true,
        selectedOptionId: true,
        isCorrect: true,
        pointsAwarded: true,
      },
    });

    const creatorPick = picks.find((p) => p.userId === rivalry.creatorId) || null;
    const opponentPick = picks.find((p) => p.userId === rivalry.opponentId) || null;

    return {
      ...rivalry,
      prediction: toPredictionView(rivalry.prediction),
      creatorPick,
      opponentPick,
    };
  }
}

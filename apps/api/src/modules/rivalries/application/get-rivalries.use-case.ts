import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { toPredictionView } from '../../predictions/prediction-view';

@Injectable()
export class GetRivalriesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, statusFilter?: string) {
    let statusQuery: any = undefined;

    if (statusFilter && statusFilter !== 'ALL') {
      switch (statusFilter) {
        case 'LIVE':
          statusQuery = { in: ['ACTIVE'] };
          break;
        case 'PENDING':
          statusQuery = { in: ['PENDING'] };
          break;
        case 'SETTLED':
          statusQuery = { in: ['RESOLVED', 'DECLINED'] };
          break;
        default:
          statusQuery = undefined;
      }
    }

    const rivalries = await this.prisma.rivalry.findMany({
      where: {
        OR: [{ creatorId: userId }, { opponentId: userId }],
        ...(statusQuery ? { status: statusQuery } : {}),
      },
      include: {
        prediction: {
          include: { optionRows: { orderBy: { sortOrder: 'asc' } } },
        },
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
      orderBy: { createdAt: 'desc' },
    });

    const predictionIds = rivalries.map((row) => row.predictionId);
    const picks = await this.prisma.userPrediction.findMany({
      where: { predictionId: { in: predictionIds } },
      select: {
        predictionId: true,
        userId: true,
        selectedOption: true,
        selectedOptionId: true,
      },
    });

    return rivalries.map((rivalry) => {
      const creatorPick = picks.find(
        (pick) => pick.predictionId === rivalry.predictionId && pick.userId === rivalry.creatorId,
      );
      const opponentPick = picks.find(
        (pick) => pick.predictionId === rivalry.predictionId && pick.userId === rivalry.opponentId,
      );
      return {
        ...rivalry,
        prediction: toPredictionView(rivalry.prediction),
        creatorPick: creatorPick?.selectedOption ?? null,
        opponentPick: opponentPick?.selectedOption ?? null,
        creatorPickOptionId: creatorPick?.selectedOptionId ?? null,
        opponentPickOptionId: opponentPick?.selectedOptionId ?? null,
      };
    });
  }
}

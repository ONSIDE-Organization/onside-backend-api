// src/modules/rivalries/application/resolve-rivalry.use-case.ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { UserPrediction } from '@prisma/client';

@Injectable()
export class ResolveRivalryUseCase {
  private readonly logger = new Logger(ResolveRivalryUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolve ALL rivalries attached to this prediction.
   * A prediction can be shared by multiple rivalries (prediction-first flow),
   * so we resolve each one independently.
   */
  async execute(predictionId: string): Promise<void> {
    const prediction = await this.prisma.prediction.findUnique({
      where: { id: predictionId },
    });

    if (!prediction) return;

    const rivalries = await this.prisma.rivalry.findMany({
      where: {
        predictionId,
        status: { in: ['PENDING', 'ACTIVE'] }, // skip already-resolved
      },
    });

    if (rivalries.length === 0) return;

    // Fetch picks once for all rivalries on this prediction
    const picks: UserPrediction[] = await this.prisma.userPrediction.findMany({
      where: { predictionId },
    });

    for (const rivalry of rivalries) {
      const creatorPick = picks.find((p) => p.userId === rivalry.creatorId);
      const opponentPick = picks.find((p) => p.userId === rivalry.opponentId);

      let winnerId: string | null = null;

      if (creatorPick?.isCorrect && !opponentPick?.isCorrect) {
        winnerId = rivalry.creatorId;
      } else if (!creatorPick?.isCorrect && opponentPick?.isCorrect) {
        winnerId = rivalry.opponentId;
      }
      // If both correct, both wrong, or either didn't pick → draw (winnerId = null)

      await this.prisma.rivalry.update({
        where: { id: rivalry.id },
        data: {
          status: 'RESOLVED',
          winnerId,
          resolvedAt: new Date(),
        },
      });

      this.logger.log({
        msg: 'rivalry-resolved',
        rivalryId: rivalry.id,
        predictionId,
        winnerId,
        creatorPicked: !!creatorPick,
        opponentPicked: !!opponentPick,
      });
    }
  }
}
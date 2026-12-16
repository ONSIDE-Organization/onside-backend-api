import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ResolveRivalryUseCase } from '../../rivalries/application/resolve-rivalry.use-case';

@Injectable()
export class ScorePredictionsUseCase {
  private readonly logger = new Logger(ScorePredictionsUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly resolveRivalry: ResolveRivalryUseCase,
  ) {}

  async executeForMatch(matchId: string): Promise<number> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match || match.status !== 'FINISHED' || !match.result) {
      return 0;
    }

    const predictions = await this.prisma.prediction.findMany({
      where: {
        matchId,
        status: 'OPEN',
        resolutionType: 'AUTO_FIXTURE_RESULT',
      },
      include: {
        userPicks: true, // fetch picks once per prediction
      },
    });

    let scored = 0;

    for (const prediction of predictions) {
      const options = prediction.options as string[];

      const config = prediction.resolutionConfig as {
        resultToOption?: Record<string, string>;
      } | null;

      const correctOption = config?.resultToOption?.[match.result];

      if (!correctOption || !options.includes(correctOption)) {
        this.logger.warn(
          `Cannot resolve prediction ${prediction.id}: no mapping for result ${match.result}`,
        );
        continue;
      }

      // ── Atomic: resolve prediction + score all picks ────────────
      await this.prisma.$transaction(async (tx) => {
        await tx.prediction.update({
          where: { id: prediction.id },
          data: {
            status: 'RESOLVED',
            correctOption,
            resolvedAt: new Date(),
          },
        });

        for (const pick of prediction.userPicks) {
          const isCorrect = pick.selectedOption === correctOption;
          await tx.userPrediction.update({
            where: { id: pick.id },
            data: {
              isCorrect,
              pointsAwarded: isCorrect ? prediction.pointsValue : 0,
            },
          });
        }
      });

      // ── Resolve rivalries (outside transaction — own idempotency) ─
      try {
        await this.resolveRivalry.execute(prediction.id);
      } catch (error) {
        this.logger.error(
          `Failed to resolve rivalries for prediction ${prediction.id}`,
          error instanceof Error ? error.stack : String(error),
        );
        // Don't rethrow — recovery sweep will catch it next cycle
      }

      scored++;
    }

    this.logger.log(`Scored ${scored} predictions for match ${matchId}`);
    return scored;
  }

  async executeBatch(): Promise<number> {
    const matches = await this.prisma.match.findMany({
      where: {
        status: 'FINISHED',
        result: { not: null },
        predictions: {
          some: { status: 'OPEN' },
        },
      },
      select: { id: true },
    });

    let total = 0;
    for (const match of matches) {
      total += await this.executeForMatch(match.id);
    }
    return total;
  }
}
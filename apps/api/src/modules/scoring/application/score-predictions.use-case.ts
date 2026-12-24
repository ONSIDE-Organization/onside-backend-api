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
    const matchResult = match.result;

    const predictions = await this.prisma.prediction.findMany({
      where: {
        matchId,
        status: { in: ['OPEN', 'LOCKED'] },
        resolutionType: 'AUTO_FIXTURE_RESULT',
      },
      include: {
        userPicks: true,
        optionRows: true,
      },
    });

    let scored = 0;

    for (const prediction of predictions) {
      const config = prediction.resolutionConfig as {
        resultToOptionKey?: Record<string, string>;
        resultToOption?: Record<string, string>;
      } | null;

      const key = config?.resultToOptionKey?.[matchResult] ?? matchResult;
      let correct = prediction.optionRows.find((option) => option.key === key);
      if (!correct && config?.resultToOption?.[matchResult]) {
        correct = prediction.optionRows.find(
          (option) => option.label === config.resultToOption?.[matchResult],
        );
      }

      if (!correct) {
        this.logger.warn(
          `Cannot resolve prediction ${prediction.id}: no option for result ${matchResult}`,
        );
        continue;
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.prediction.update({
          where: { id: prediction.id },
          data: {
            status: 'RESOLVED',
            correctOption: correct!.label,
            correctOptionId: correct!.id,
            resolvedAt: new Date(),
          },
        });

        for (const pick of prediction.userPicks) {
          const isCorrect =
            pick.selectedOptionId === correct!.id ||
            (!pick.selectedOptionId && pick.selectedOption === correct!.label);
          await tx.userPrediction.update({
            where: { id: pick.id },
            data: {
              isCorrect,
              pointsAwarded: isCorrect ? prediction.pointsValue : 0,
            },
          });
        }
      });

      try {
        await this.resolveRivalry.execute(prediction.id);
      } catch (error) {
        this.logger.error(
          `Failed to resolve rivalries for prediction ${prediction.id}`,
          error instanceof Error ? error.stack : String(error),
        );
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
          some: { status: { in: ['OPEN', 'LOCKED'] } },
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

  async resolveManual(predictionId: string, correctOptionId: string) {
    const prediction = await this.prisma.prediction.findUnique({
      where: { id: predictionId },
      include: { optionRows: true, userPicks: true },
    });
    if (!prediction) return null;

    const correct = prediction.optionRows.find((option) => option.id === correctOptionId);
    if (!correct) {
      return { error: 'INVALID_OPTION' as const };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.prediction.update({
        where: { id: prediction.id },
        data: {
          status: 'RESOLVED',
          correctOption: correct.label,
          correctOptionId: correct.id,
          resolvedAt: new Date(),
        },
      });

      for (const pick of prediction.userPicks) {
        const isCorrect = pick.selectedOptionId === correct.id;
        await tx.userPrediction.update({
          where: { id: pick.id },
          data: {
            isCorrect,
            pointsAwarded: isCorrect ? prediction.pointsValue : 0,
          },
        });
      }
    });

    await this.resolveRivalry.execute(prediction.id);
    return { success: true, predictionId, correctOptionId };
  }
}

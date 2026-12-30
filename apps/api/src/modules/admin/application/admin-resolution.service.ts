import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ScorePredictionsUseCase } from '../../scoring/application/score-predictions.use-case';

@Injectable()
export class AdminResolutionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scoring: ScorePredictionsUseCase,
  ) {}

  async getOne(predictionId: string) {
    const prediction = await this.prisma.prediction.findUnique({
      where: { id: predictionId },
      include: {
        optionRows: { orderBy: { sortOrder: 'asc' } },
        match: { select: { homeTeam: true, awayTeam: true, status: true, result: true } },
        userPicks: { select: { id: true, selectedOptionId: true, selectedOption: true } },
      },
    });
    if (!prediction) {
      throw new NotFoundException({
        status: 404,
        code: 'PREDICTION_NOT_FOUND',
        message: 'Prediction not found.',
      });
    }

    return {
      id: prediction.id,
      market: prediction.question,
      fixture: prediction.match
        ? `${prediction.match.homeTeam} vs ${prediction.match.awayTeam}`
        : 'Matchweek market',
      mode: prediction.resolutionType,
      status: prediction.status,
      deadline: prediction.deadline,
      options: prediction.optionRows.map((option) => ({
        id: option.id,
        label: option.label,
        picks: prediction.userPicks.filter(
          (pick) => pick.selectedOptionId === option.id || pick.selectedOption === option.label,
        ).length,
      })),
    };
  }

  async resolve(predictionId: string, correctOptionId: string) {
    const prediction = await this.requireOpen(predictionId);
    const result = await this.scoring.resolveManual(prediction.id, correctOptionId);
    if (!result || 'error' in result) {
      throw new BadRequestException({
        status: 400,
        code: 'INVALID_OPTION',
        message: 'Choose one of the prediction options.',
      });
    }
    return result;
  }

  async voidPrediction(predictionId: string) {
    const prediction = await this.requireOpen(predictionId);
    await this.prisma.prediction.update({
      where: { id: prediction.id },
      data: { status: 'VOID', resolvedAt: new Date() },
    });
    return { success: true, predictionId: prediction.id, status: 'VOID' };
  }

  private async requireOpen(predictionId: string) {
    const prediction = await this.prisma.prediction.findUnique({
      where: { id: predictionId },
      select: { id: true, status: true },
    });
    if (!prediction) {
      throw new NotFoundException({
        status: 404,
        code: 'PREDICTION_NOT_FOUND',
        message: 'Prediction not found.',
      });
    }
    if (prediction.status === 'RESOLVED' || prediction.status === 'VOID') {
      throw new ConflictException({
        status: 409,
        code: 'PREDICTION_ALREADY_SETTLED',
        message: 'This prediction is already settled.',
      });
    }
    return prediction;
  }
}

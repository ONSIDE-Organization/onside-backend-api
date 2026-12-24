import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { ScorePredictionsUseCase } from '../../scoring/application/score-predictions.use-case';

@Injectable()
export class ResolveLeaguePredictionUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scorePredictions: ScorePredictionsUseCase,
  ) {}

  async execute(
    userId: string,
    leagueId: string,
    predictionId: string,
    correctOptionId: string,
  ) {
    const league = await this.prisma.league.findUnique({ where: { id: leagueId } });
    if (!league) {
      throw new NotFoundException({
        status: 404,
        code: 'LEAGUE_NOT_FOUND',
        message: 'League not found',
      });
    }
    if (league.ownerId !== userId) {
      throw new ForbiddenException({
        status: 403,
        code: 'NOT_LEAGUE_OWNER',
        message: 'Only the league owner can resolve manual predictions.',
      });
    }

    const prediction = await this.prisma.prediction.findUnique({
      where: { id: predictionId },
      include: { optionRows: true },
    });
    if (!prediction || prediction.leagueId !== leagueId) {
      throw new NotFoundException({
        status: 404,
        code: 'PREDICTION_NOT_FOUND',
        message: 'Prediction not found in this league.',
      });
    }
    if (prediction.resolutionType !== 'MANUAL') {
      throw new BadRequestException({
        status: 400,
        code: 'NOT_MANUAL_PREDICTION',
        message: 'Only MANUAL predictions can be resolved by the league owner.',
      });
    }
    if (prediction.status === 'RESOLVED') {
      throw new BadRequestException({
        status: 400,
        code: 'PREDICTION_ALREADY_RESOLVED',
        message: 'This prediction has already been resolved.',
      });
    }
    if (!prediction.optionRows.some((option) => option.id === correctOptionId)) {
      throw new BadRequestException({
        status: 400,
        code: 'INVALID_OPTION',
        message: 'correctOptionId does not belong to this prediction.',
      });
    }

    return this.scorePredictions.resolveManual(predictionId, correctOptionId);
  }
}

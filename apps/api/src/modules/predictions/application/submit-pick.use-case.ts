import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { SubmitPicksDto } from '../api/dto/submit-pick.dto';

@Injectable()
export class SubmitPicksUseCase {
  private readonly logger = new Logger(SubmitPicksUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, dto: SubmitPicksDto) {
    const matchweek = await this.prisma.matchweek.findUnique({
      where: { id: dto.matchweekId },
    });

    if (!matchweek) {
      throw new NotFoundException({
        status: 404,
        code: 'MATCHWEEK_NOT_FOUND',
        message: 'Matchweek not found.',
      });
    }

    if (new Date() > matchweek.deadline) {
      throw new BadRequestException({
        status: 400,
        code: 'MATCHWEEK_LOCKED',
        message: 'This matchweek is locked. The deadline has passed.',
      });
    }

    const predictionIds = dto.picks.map((p) => p.predictionId);
    if (new Set(predictionIds).size !== predictionIds.length) {
      throw new BadRequestException({
        status: 400,
        code: 'DUPLICATE_PREDICTION',
        message: 'Each prediction can only be submitted once in a request.',
      });
    }

    const predictions = await this.prisma.prediction.findMany({
      where: {
        id: { in: predictionIds },
        matchweekId: dto.matchweekId,
      },
      include: {
        optionRows: true,
        rivalries: {
          select: { id: true, creatorId: true, opponentId: true, status: true },
        },
      },
    });

    if (predictions.length !== predictionIds.length) {
      throw new BadRequestException({
        status: 400,
        code: 'INVALID_PREDICTIONS',
        message:
          'One or more predictions are invalid or do not belong to this matchweek.',
      });
    }

    for (const prediction of predictions) {
      const now = new Date();

      if (prediction.status !== 'OPEN') {
        throw new BadRequestException({
          status: 400,
          code: 'PREDICTION_NOT_OPEN',
          message: `Prediction "${prediction.question}" is no longer accepting picks.`,
        });
      }

      if (now > prediction.deadline) {
        throw new BadRequestException({
          status: 400,
          code: 'PREDICTION_LOCKED',
          message: `Prediction "${prediction.question}" is locked. Its deadline has passed.`,
        });
      }

      if (prediction.leagueId) {
        const membership = await this.prisma.leagueMember.findUnique({
          where: {
            leagueId_userId: { leagueId: prediction.leagueId, userId },
          },
          select: { id: true },
        });

        if (!membership) {
          throw new BadRequestException({
            status: 400,
            code: 'NOT_LEAGUE_MEMBER',
            message:
              `You cannot submit a pick for "${prediction.question}" because you are not a member of its league.`,
          });
        }
      }

      const activeRivalries = prediction.rivalries.filter(
        (r) => r.status === 'PENDING' || r.status === 'ACTIVE',
      );

      if (prediction.scope === 'RIVALRY' || activeRivalries.length > 0) {
        const isParticipant = activeRivalries.some(
          (r) => r.creatorId === userId || r.opponentId === userId,
        );

        if (!isParticipant) {
          throw new ForbiddenException({
            status: 403,
            code: 'NOT_RIVALRY_PARTICIPANT',
            message:
              `You are not a participant in the rivalry for "${prediction.question}".`,
          });
        }
      }
    }

    const optionByPrediction = new Map(
      predictions.map((prediction) => [
        prediction.id,
        new Map(prediction.optionRows.map((option) => [option.id, option])),
      ]),
    );

    for (const pick of dto.picks) {
      const options = optionByPrediction.get(pick.predictionId);
      if (!options?.has(pick.selectedOptionId)) {
        throw new BadRequestException({
          status: 400,
          code: 'INVALID_OPTION',
          message: `Selected option does not belong to prediction ${pick.predictionId}.`,
        });
      }
    }

    const results = await this.prisma.$transaction(
      dto.picks.map((pick) => {
        const option = optionByPrediction.get(pick.predictionId)!.get(pick.selectedOptionId)!;
        return this.prisma.userPrediction.upsert({
          where: {
            predictionId_userId: {
              predictionId: pick.predictionId,
              userId,
            },
          },
          update: {
            selectedOption: option.label,
            selectedOptionId: option.id,
            submittedAt: new Date(),
          },
          create: {
            predictionId: pick.predictionId,
            userId,
            selectedOption: option.label,
            selectedOptionId: option.id,
          },
        });
      }),
    );

    this.logger.log({
      msg: 'picks-submitted',
      userId,
      matchweekId: dto.matchweekId,
      count: results.length,
      predictionIds,
    });

    return {
      success: true,
      submittedCount: results.length,
      matchweekId: dto.matchweekId,
    };
  }
}

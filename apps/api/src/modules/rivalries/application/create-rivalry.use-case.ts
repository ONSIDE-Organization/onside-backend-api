import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { CreateRivalryDto } from '../api/dto/create-rivalry.dto';
import { writePredictionOptions } from '../../predictions/create-prediction-options';
import { toPredictionView } from '../../predictions/prediction-view';

@Injectable()
export class CreateRivalryUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(creatorId: string, dto: CreateRivalryDto) {
    const opponent = await this.prisma.user.findUnique({
      where: { id: dto.opponentId },
    });
    if (!opponent || opponent.deletedAt) {
      throw new NotFoundException({
        status: 404,
        code: 'OPPONENT_NOT_FOUND',
        message: 'Opponent not found',
      });
    }
    if (creatorId === dto.opponentId) {
      throw new BadRequestException({
        status: 400,
        code: 'INVALID_OPPONENT',
        message: 'You cannot challenge yourself',
      });
    }

    const currentMatchweek = await this.prisma.matchweek.findFirst({
      where: { status: { in: ['UPCOMING', 'LIVE'] } },
      orderBy: { deadline: 'asc' },
    });

    if (!currentMatchweek) {
      throw new BadRequestException({
        status: 400,
        code: 'NO_ACTIVE_MATCHWEEK',
        message: 'No active matchweek to attach rivalry',
      });
    }

    let predictionId: string;

    if (!dto.predictionId) {
      predictionId = await this.prisma.$transaction(async (tx) => {
        const created = await tx.prediction.create({
          data: {
            matchweekId: currentMatchweek.id,
            scope: 'RIVALRY',
            category: dto.category,
            question: dto.statement,
            options: ['Yes', 'No'],
            resolutionType: 'MANUAL',
            deadline: currentMatchweek.deadline,
          },
        });
        await writePredictionOptions(tx, created.id, [
          { label: 'Yes', key: 'YES' },
          { label: 'No', key: 'NO' },
        ]);
        return created.id;
      });
    } else {
      const source = await this.prisma.prediction.findUnique({
        where: { id: dto.predictionId },
        include: { optionRows: { orderBy: { sortOrder: 'asc' } } },
      });

      if (!source) {
        throw new NotFoundException({
          status: 404,
          code: 'PREDICTION_NOT_FOUND',
          message: 'The prediction you are trying to challenge does not exist.',
        });
      }

      if (source.scope === 'CATALOG') {
        predictionId = await this.prisma.$transaction(async (tx) => {
          const cloned = await tx.prediction.create({
            data: {
              matchweekId: source.matchweekId,
              matchId: source.matchId,
              scope: 'RIVALRY',
              category: source.category,
              question: source.question,
              options: source.optionRows.map((row) => row.label),
              resolutionType: source.resolutionType,
              resolutionConfig: source.resolutionConfig ?? undefined,
              deadline: source.deadline,
              pointsValue: source.pointsValue,
            },
          });
          await writePredictionOptions(
            tx,
            cloned.id,
            source.optionRows.map((row) => ({
              label: row.label,
              key: row.key,
              clubId: row.clubId,
              playerId: row.playerId,
            })),
          );

          const creatorPick = await tx.userPrediction.findUnique({
            where: {
              predictionId_userId: { predictionId: source.id, userId: creatorId },
            },
          });
          if (creatorPick) {
            const clonedOptions = await tx.predictionOption.findMany({
              where: { predictionId: cloned.id },
            });
            const mapped =
              clonedOptions.find((option) => option.key === source.optionRows.find((row) => row.id === creatorPick.selectedOptionId)?.key) ??
              clonedOptions.find((option) => option.label === creatorPick.selectedOption);
            if (mapped) {
              await tx.userPrediction.create({
                data: {
                  predictionId: cloned.id,
                  userId: creatorId,
                  selectedOption: mapped.label,
                  selectedOptionId: mapped.id,
                },
              });
            }
          }

          return cloned.id;
        });
      } else {
        predictionId = source.id;
      }
    }

    const rivalry = await this.prisma.rivalry.create({
      data: {
        creatorId,
        opponentId: dto.opponentId,
        predictionId,
        status: 'PENDING',
      },
      include: {
        prediction: { include: { optionRows: { orderBy: { sortOrder: 'asc' } } } },
        opponent: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });

    return {
      ...rivalry,
      prediction: toPredictionView(rivalry.prediction),
    };
  }
}

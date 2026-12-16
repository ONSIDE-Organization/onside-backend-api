// import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
// import { PrismaService } from '../../../infra/prisma/prisma.service';
// import { SubmitPicksDto } from '../api/dto/submit-pick.dto';

// @Injectable()
// export class SubmitPicksUseCase {
//   constructor(private readonly prisma: PrismaService) {}

//   async execute(userId: string, dto: SubmitPicksDto) {
//     const matchweek = await this.prisma.matchweek.findUnique({
//       where: { id: dto.matchweekId },
//     });

//     if (!matchweek) {
//       throw new NotFoundException({ status: 404, code: 'MATCHWEEK_NOT_FOUND', message: 'Matchweek not found' });
//     }

//     // 1. Validate deadline
//     if (new Date() > matchweek.deadline) {
//       throw new BadRequestException({
//         status: 400,
//         code: 'MATCHWEEK_LOCKED',
//         message: 'This matchweek is locked. The deadline has passed.',
//       });
//     }

//     // 2. Validate all predictions exist and options are valid
//     const predictionIds = dto.picks.map((p: SubmitPicksDto['picks'][number]) => p.predictionId);
//     const predictions = await this.prisma.prediction.findMany({
//       where: { id: { in: predictionIds }, matchweekId: dto.matchweekId },
//     });

//     if (predictions.length !== predictionIds.length) {
//       throw new BadRequestException({
//         status: 400,
//         code: 'INVALID_PREDICTIONS',
//         message: 'One or more predictions are invalid or do not belong to this matchweek.',
//       });
//     }

//     for (const pick of dto.picks) {
//       const prediction = predictions.find((p: (typeof predictions)[number]) => p.id === pick.predictionId)!;
//       const options = prediction.options as string[];
//       if (!options.includes(pick.selectedOption)) {
//         throw new BadRequestException({
//           status: 400,
//           code: 'INVALID_OPTION',
//           message: `Invalid option for prediction ${prediction.id}.`,
//         });
//       }
//     }

//     // 3. Upsert all picks in a transaction
//     const results = await this.prisma.$transaction(
//       dto.picks.map((pick: SubmitPicksDto['picks'][number]) =>
//         this.prisma.userPrediction.upsert({
//           where: {
//             predictionId_userId: { predictionId: pick.predictionId, userId },
//           },
//           update: { selectedOption: pick.selectedOption, submittedAt: new Date() },
//           create: {
//             predictionId: pick.predictionId,
//             userId,
//             selectedOption: pick.selectedOption,
//           },
//         })
//       )
//     );

//     return { success: true, submittedCount: results.length };
//   }
// }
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
    // ── 1. Matchweek must exist ────────────────────────────────────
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

    // ── 2. Matchweek-level deadline guard ──────────────────────────
    if (new Date() > matchweek.deadline) {
      throw new BadRequestException({
        status: 400,
        code: 'MATCHWEEK_LOCKED',
        message: 'This matchweek is locked. The deadline has passed.',
      });
    }

    // ── 3. Fetch predictions + their rivalry links ─────────────────
    // Note: schema uses `rivalries Rivalry[]` (plural), NOT `rivalry`.
    const predictionIds = dto.picks.map((p) => p.predictionId);

    const predictions = await this.prisma.prediction.findMany({
      where: {
        id: { in: predictionIds },
        matchweekId: dto.matchweekId,
      },
      include: {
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

    // ── 4. Per-prediction business-rule checks ────────────────────
    for (const prediction of predictions) {
      const now = new Date();

      // 4a. Must be OPEN
      if (prediction.status !== 'OPEN') {
        throw new BadRequestException({
          status: 400,
          code: 'PREDICTION_NOT_OPEN',
          message: `Prediction "${prediction.question}" is no longer accepting picks.`,
        });
      }

      // 4b. Per-prediction deadline
      if (now > prediction.deadline) {
        throw new BadRequestException({
          status: 400,
          code: 'PREDICTION_LOCKED',
          message: `Prediction "${prediction.question}" is locked. Its deadline has passed.`,
        });
      }

      // 4c. League-scoped predictions require league membership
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

      // 4d. Rivalry predictions: only participants can pick
      //     A prediction may have multiple rivalries attached (schema: Rivalry[]).
      //     If ANY active/pending rivalry exists for this prediction,
      //     the user must be a participant in at least one of them.
      const activeRivalries = prediction.rivalries.filter(
        (r) => r.status === 'PENDING' || r.status === 'ACTIVE',
      );

      if (activeRivalries.length > 0) {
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

    // ── 5. Validate selected options ──────────────────────────────
    for (const pick of dto.picks) {
      const prediction = predictions.find((p) => p.id === pick.predictionId)!;
      const options = prediction.options as string[];

      if (!options.includes(pick.selectedOption)) {
        throw new BadRequestException({
          status: 400,
          code: 'INVALID_OPTION',
          message:
            `"${pick.selectedOption}" is not a valid option for "${prediction.question}". ` +
            `Valid options: ${options.join(', ')}.`,
        });
      }
    }

    // ── 6. Upsert all picks atomically ────────────────────────────
    const results = await this.prisma.$transaction(
      dto.picks.map((pick) =>
        this.prisma.userPrediction.upsert({
          where: {
            predictionId_userId: {
              predictionId: pick.predictionId,
              userId,
            },
          },
          update: {
            selectedOption: pick.selectedOption,
            submittedAt: new Date(),
          },
          create: {
            predictionId: pick.predictionId,
            userId,
            selectedOption: pick.selectedOption,
          },
        }),
      ),
    );

    // ── 7. Observability ──────────────────────────────────────────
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
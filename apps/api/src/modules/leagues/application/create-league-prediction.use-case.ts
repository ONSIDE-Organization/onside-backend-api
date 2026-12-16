import {
  Injectable, Logger, ForbiddenException, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { CreateLeaguePredictionDto } from '../api/dto/create-league-prediction.dto';

@Injectable()
export class CreateLeaguePredictionUseCase {
  private readonly logger = new Logger(CreateLeaguePredictionUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, dto: CreateLeaguePredictionDto) {
    // 1. Verify league exists + caller is a member
    const membership = await this.prisma.leagueMember.findUnique({
      where: { leagueId_userId: { leagueId: dto.leagueId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException({
        status: 403,
        code: 'NOT_LEAGUE_MEMBER',
        message: 'You must be a member of this league to add predictions.',
      });
    }

    // 2. Verify matchweek exists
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

    // 3. Deadline must be in the future and before matchweek deadline
    const deadline = new Date(dto.deadline);
    if (deadline <= new Date()) {
      throw new BadRequestException({
        status: 400,
        code: 'DEADLINE_IN_PAST',
        message: 'Prediction deadline must be in the future.',
      });
    }
    if (deadline > matchweek.deadline) {
      throw new BadRequestException({
        status: 400,
        code: 'DEADLINE_AFTER_MATCHWEEK',
        message: 'Prediction deadline cannot be after the matchweek deadline.',
      });
    }

    // 4. Dedupe options
    const uniqueOptions = Array.from(new Set(dto.options.map((o) => o.trim())));
    if (uniqueOptions.length !== dto.options.length) {
      throw new BadRequestException({
        status: 400,
        code: 'DUPLICATE_OPTIONS',
        message: 'Prediction options must be unique.',
      });
    }

    // 5. Create the league-scoped prediction
    const prediction = await this.prisma.prediction.create({
      data: {
        matchweekId: dto.matchweekId,
        leagueId: dto.leagueId,
        category: dto.category,
        question: dto.question,
        options: uniqueOptions,
        resolutionType: dto.resolutionType,
       // resolutionConfig: dto.resolutionConfig ?? undefined,
        pointsValue: dto.pointsValue,
        deadline,
      },
      include: {
        league: { select: { id: true, name: true } },
        matchweek: { select: { id: true, weekNumber: true, season: true } },
      },
    });

    this.logger.log({
      msg: 'league-prediction-created',
      predictionId: prediction.id,
      leagueId: dto.leagueId,
      createdBy: userId,
    });

    return prediction;
  }
}
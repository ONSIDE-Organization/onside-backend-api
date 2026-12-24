import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class GetClubsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(competitionId?: string) {
    const season = competitionId
      ? await this.prisma.season.findFirst({
          where: { competitionId, isCurrent: true },
        })
      : null;

    if (competitionId && !season) {
      throw new NotFoundException({
        status: 404,
        code: 'COMPETITION_SEASON_NOT_FOUND',
        message: 'No current season found for that competition.',
      });
    }

    const memberships = await this.prisma.competitionClub.findMany({
      where: season
        ? { seasonId: season.id }
        : { season: { isCurrent: true } },
      include: {
        club: true,
        season: { include: { competition: true } },
      },
      orderBy: { club: { name: 'asc' } },
    });

    return memberships.map((row) => ({
      ...row.club,
      competition: {
        id: row.season.competition.id,
        slug: row.season.competition.slug,
        name: row.season.competition.name,
      },
      seasonId: row.seasonId,
    }));
  }
}

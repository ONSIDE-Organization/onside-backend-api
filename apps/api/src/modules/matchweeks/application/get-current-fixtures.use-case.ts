import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { compareCompetitionSlug } from '../../catalog/catalog.constants';
import { toPredictionView } from '../../predictions/prediction-view';

@Injectable()
export class GetCurrentFixturesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute() {
    const competitions = (await this.prisma.competition.findMany()).sort((a, b) =>
      compareCompetitionSlug(a.slug, b.slug),
    );

    const payload = [];
    for (const competition of competitions) {
      const matchweek = await this.currentMatchweek(competition.id);
      payload.push({
        competition: {
          id: competition.id,
          slug: competition.slug,
          name: competition.name,
          countryCode: competition.countryCode,
        },
        matchweek: matchweek
          ? {
              id: matchweek.id,
              competitionId: matchweek.competitionId,
              seasonId: matchweek.seasonId,
              season: matchweek.season,
              weekNumber: matchweek.weekNumber,
              deadline: matchweek.deadline,
              status: matchweek.status,
              matches: matchweek.matches,
              predictions: matchweek.predictions.map(toPredictionView),
            }
          : null,
      });
    }

    return { competitions: payload };
  }

  async forMatchweek(id: string) {
    const matchweek = await this.prisma.matchweek.findUnique({
      where: { id },
      include: this.matchweekInclude(),
    });
    if (!matchweek) return null;
    return {
      competition: {
        id: matchweek.competition.id,
        slug: matchweek.competition.slug,
        name: matchweek.competition.name,
        countryCode: matchweek.competition.countryCode,
      },
      matchweek: {
        id: matchweek.id,
        competitionId: matchweek.competitionId,
        seasonId: matchweek.seasonId,
        season: matchweek.season,
        weekNumber: matchweek.weekNumber,
        deadline: matchweek.deadline,
        status: matchweek.status,
        matches: matchweek.matches,
        predictions: matchweek.predictions.map(toPredictionView),
      },
    };
  }

  private matchweekInclude() {
    return {
      competition: true,
      matches: {
        orderBy: { kickoff: 'asc' as const },
        include: {
          homeClub: { select: { id: true, name: true, shortName: true, badgeUrl: true } },
          awayClub: { select: { id: true, name: true, shortName: true, badgeUrl: true } },
        },
      },
      predictions: {
        where: { scope: 'CATALOG' as const },
        include: { optionRows: { orderBy: { sortOrder: 'asc' as const } } },
        orderBy: { deadline: 'asc' as const },
      },
    };
  }

  private async currentMatchweek(competitionId: string) {
    const now = new Date();
    const upcoming = await this.prisma.matchweek.findFirst({
      where: {
        competitionId,
        deadline: { gte: now },
      },
      orderBy: { deadline: 'asc' },
      include: this.matchweekInclude(),
    });
    if (upcoming) return upcoming;

    return this.prisma.matchweek.findFirst({
      where: { competitionId },
      orderBy: { deadline: 'desc' },
      include: this.matchweekInclude(),
    });
  }
}

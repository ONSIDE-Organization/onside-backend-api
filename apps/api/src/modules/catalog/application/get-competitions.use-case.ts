import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { compareCompetitionSlug } from '../catalog.constants';

@Injectable()
export class GetCompetitionsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute() {
    const competitions = await this.prisma.competition.findMany({
      include: {
        seasons: {
          where: { isCurrent: true },
          take: 1,
        },
      },
    });
    return competitions.sort((a, b) => compareCompetitionSlug(a.slug, b.slug));
  }
}

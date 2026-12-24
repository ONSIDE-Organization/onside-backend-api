import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class GetClubDetailUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(clubId: string) {
    const club = await this.prisma.club.findUnique({ where: { id: clubId } });
    if (!club) {
      throw new NotFoundException({
        status: 404,
        code: 'CLUB_NOT_FOUND',
        message: 'Club not found.',
      });
    }

    const currentSeasons = await this.prisma.season.findMany({
      where: { isCurrent: true },
      select: { id: true },
    });

    const squad = await this.prisma.clubPlayer.findMany({
      where: {
        clubId,
        seasonId: { in: currentSeasons.map((season) => season.id) },
      },
      include: { player: true },
      orderBy: [{ player: { position: 'asc' } }, { jerseyNumber: 'asc' }],
    });

    return {
      ...club,
      players: squad.map((row) => ({
        id: row.player.id,
        name: row.player.name,
        shortName: row.player.shortName,
        position: row.player.position,
        nationality: row.player.nationality,
        dateOfBirth: row.player.dateOfBirth,
        photoUrl: row.player.photoUrl,
        jerseyNumber: row.jerseyNumber,
        availability: row.availability,
        injuryType: row.injuryType,
        injuryExpectedReturn: row.injuryExpectedReturn,
      })),
    };
  }
}

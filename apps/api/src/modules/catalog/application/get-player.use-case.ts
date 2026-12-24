import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class GetPlayerUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(playerId: string) {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
      include: {
        clubs: {
          where: { season: { isCurrent: true } },
          include: { club: true, season: { include: { competition: true } } },
        },
      },
    });

    if (!player) {
      throw new NotFoundException({
        status: 404,
        code: 'PLAYER_NOT_FOUND',
        message: 'Player not found.',
      });
    }

    return {
      id: player.id,
      name: player.name,
      shortName: player.shortName,
      position: player.position,
      nationality: player.nationality,
      dateOfBirth: player.dateOfBirth,
      photoUrl: player.photoUrl,
      clubs: player.clubs.map((row) => ({
        clubId: row.club.id,
        clubName: row.club.name,
        jerseyNumber: row.jerseyNumber,
        competition: row.season.competition.name,
      })),
    };
  }
}

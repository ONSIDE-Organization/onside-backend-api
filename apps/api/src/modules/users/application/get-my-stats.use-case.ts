import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class GetMyStatsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string) {
    const picks = await this.prisma.userPrediction.findMany({
      where: { userId, isCorrect: { not: null } },
      select: { isCorrect: true, submittedAt: true },
      orderBy: { submittedAt: 'desc' },
    });

    const scored = picks.length;
    const wins = picks.filter((pick) => pick.isCorrect).length;
    const losses = scored - wins;

    let streak = 0;
    for (const pick of picks) {
      if (!pick.isCorrect) break;
      streak += 1;
    }

    const rivalryWins = await this.prisma.rivalry.count({
      where: { winnerId: userId, status: 'RESOLVED' },
    });
    const rivalryLosses = await this.prisma.rivalry.count({
      where: {
        status: 'RESOLVED',
        winnerId: { not: null },
        OR: [{ creatorId: userId }, { opponentId: userId }],
        NOT: { winnerId: userId },
      },
    });

    return {
      accuracyPercent: scored === 0 ? 0 : Math.round((wins / scored) * 100),
      wins: rivalryWins,
      losses: rivalryLosses,
      streak,
      scoredPicks: scored,
      correctPicks: wins,
      incorrectPicks: losses,
    };
  }
}

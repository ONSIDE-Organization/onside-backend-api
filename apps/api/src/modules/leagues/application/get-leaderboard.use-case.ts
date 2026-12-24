import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

export interface LeaderboardRow {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  totalPoints: number;
  correctPicks: number;
  totalPicks: number;
}

@Injectable()
export class GetLeaderboardUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, leagueId: string, matchweekId?: string): Promise<LeaderboardRow[]> {
    const league = await this.prisma.league.findUnique({ where: { id: leagueId } });
    if (!league) {
      throw new NotFoundException({
        status: 404,
        code: 'LEAGUE_NOT_FOUND',
        message: 'League not found',
      });
    }

    const membership = await this.prisma.leagueMember.findUnique({
      where: { leagueId_userId: { leagueId, userId } },
    });
    if (!membership) {
      throw new ForbiddenException({
        status: 403,
        code: 'NOT_LEAGUE_MEMBER',
        message: 'You must be a member of this league to view the leaderboard.',
      });
    }

    const members = await this.prisma.leagueMember.findMany({
      where: { leagueId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (members.length === 0) {
      return [];
    }

    const userPredictions = await this.prisma.userPrediction.findMany({
      where: {
        userId: { in: members.map((m) => m.userId) },
        prediction: {
          leagueId,
          scope: 'PRIVATE_LEAGUE',
          ...(matchweekId ? { matchweekId } : {}),
        },
      },
      select: {
        userId: true,
        isCorrect: true,
        pointsAwarded: true,
      },
    });

    const statsByUser = new Map<string, {
      totalPoints: number;
      correctPicks: number;
      totalPicks: number;
    }>();

    for (const pick of userPredictions) {
      if (!statsByUser.has(pick.userId)) {
        statsByUser.set(pick.userId, {
          totalPoints: 0,
          correctPicks: 0,
          totalPicks: 0,
        });
      }
      const stats = statsByUser.get(pick.userId)!;
      stats.totalPicks += 1;
      stats.totalPoints += pick.pointsAwarded ?? 0;
      if (pick.isCorrect === true) {
        stats.correctPicks += 1;
      }
    }

    return members
      .map((member) => {
        const stats = statsByUser.get(member.userId) ?? {
          totalPoints: 0,
          correctPicks: 0,
          totalPicks: 0,
        };
        return {
          userId: member.userId,
          username: member.user.username,
          displayName: member.user.displayName,
          avatarUrl: member.user.avatarUrl,
          ...stats,
        };
      })
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.correctPicks !== a.correctPicks) return b.correctPicks - a.correctPicks;
        return a.username.localeCompare(b.username);
      });
  }
}

import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class GetLeagueMembersUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string, leagueId: string) {
    // 1. Verify league exists
    const league = await this.prisma.league.findUnique({
      where: { id: leagueId },
    });

    if (!league) {
      throw new NotFoundException({
        status: 404,
        code: 'LEAGUE_NOT_FOUND',
        message: 'League not found',
      });
    }

    // 2. Security check: Ensure the requesting user is actually in this league
    const membership = await this.prisma.leagueMember.findUnique({
      where: { leagueId_userId: { leagueId, userId } },
    });

    if (!membership) {
      throw new ForbiddenException({
        status: 403,
        code: 'NOT_LEAGUE_MEMBER',
        message: 'You must be a member of this league to view its members.',
      });
    }

    // 3. Find the current active matchweek
    const activeMatchweek = await this.prisma.matchweek.findFirst({
      where: { status: { in: ['UPCOMING', 'LIVE'] } },
      orderBy: { weekNumber: 'asc' },
    });

    // 4. Fetch members and their picks for the active matchweek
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
      orderBy: { joinedAt: 'asc' },
    });

    // 5. If there is an active matchweek, fetch all picks for these users
    let picksMap: Record<string, any[]> = {};
    
    if (activeMatchweek) {
      const memberIds = members.map((m) => m.userId);
      
      const picks = await this.prisma.userPrediction.findMany({
        where: {
          userId: { in: memberIds },
          prediction: { matchweekId: activeMatchweek.id },
        },
        include: {
          prediction: {
            select: { id: true, question: true, options: true, deadline: true },
          },
        },
      });

      // Group the picks by userId for easy lookup by the frontend
      picksMap = picks.reduce((acc: Record<string, any[]>, pick: (typeof picks)[number]) => {
        if (!acc[pick.userId]) acc[pick.userId] = [];
        acc[pick.userId].push({
          predictionId: pick.predictionId,
          question: pick.prediction.question,
          selectedOption: pick.selectedOption,
          submittedAt: pick.submittedAt,
        });
        return acc;
      }, {} as Record<string, any[]>);
    }

    // 6. Map the picks to the corresponding members
    return {
      matchweekId: activeMatchweek?.id || null,
      members: members.map((member: (typeof members)[number]) => ({
        joinedAt: member.joinedAt,
        user: member.user,
        activePicks: picksMap[member.userId] || [], // Empty array if they haven't picked
      })),
    };
  }
}
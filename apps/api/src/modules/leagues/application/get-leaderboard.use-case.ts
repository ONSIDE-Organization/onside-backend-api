// // import { Injectable } from '@nestjs/common';
// // import { PrismaService } from '../../../infra/prisma/prisma.service';

// // @Injectable()
// // export class GetLeaderboardUseCase {
// //   constructor(private readonly prisma: PrismaService) {}

// //   async execute(leagueId: string, matchweekId?: string) {
// //     // If a matchweekId is provided, we filter the query by it.
// //     // The Prisma raw query uses an optional parameter `$2` which is either the matchweekId or null.
    
// //     const leaderboard = await this.prisma.$queryRaw`
// //       SELECT 
// //         u.id as "userId",
// //         u.username,
// //         u."display_name" as "displayName",
// //         u."avatar_url" as "avatarUrl",
// //         COALESCE(SUM(up."points_awarded"), 0)::int as "totalPoints",
// //         COUNT(CASE WHEN up."is_correct" = true THEN 1 END)::int as "correctPicks",
// //         COUNT(up.id)::int as "totalPicks"
// //       FROM "league_members" lm
// //       JOIN "users" u ON u.id = lm.user_id
// //       LEFT JOIN "user_predictions" up ON up.user_id = u.id
// //       LEFT JOIN "predictions" p ON p.id = up."prediction_id"
// //       WHERE lm.league_id = ${leagueId}::uuid
// //       AND (${matchweekId}::uuid IS NULL OR p."matchweek_id" = ${matchweekId}::uuid)
// //       GROUP BY u.id
// //       ORDER BY "totalPoints" DESC;
// //     `;

// //     return leaderboard;
// //   }
// // }
// import { Injectable } from '@nestjs/common';
// import { PrismaService } from '../../../infra/prisma/prisma.service';

// export interface LeaderboardRow {
//   userId: string;
//   username: string;
//   displayName: string;
//   avatarUrl: string | null;
//   totalPoints: number;
//   correctPicks: number;
//   totalPicks: number;
// }

// interface RawLeaderboardRow {
//   userId: string;
//   username: string;
//   displayName: string;
//   avatarUrl: string | null;
//   totalPoints: bigint | number | string;
//   correctPicks: bigint | number | string;
//   totalPicks: bigint | number | string;
// }

// @Injectable()
// export class GetLeaderboardUseCase {
//   constructor(private readonly prisma: PrismaService) {}

//   async execute(leagueId: string, matchweekId?: string): Promise<LeaderboardRow[]> {
//     const raw = matchweekId
//       ? await this.prisma.$queryRaw<RawLeaderboardRow[]>`
//           SELECT 
//             u.id as "userId",
//             u.username,
//             u."display_name" as "displayName",
//             u."avatar_url" as "avatarUrl",
//             COALESCE(SUM(up."points_awarded"), 0) as "totalPoints",
//             COUNT(CASE WHEN up."is_correct" = true THEN 1 END) as "correctPicks",
//             COUNT(up.id) as "totalPicks"
//           FROM "league_members" lm
//           JOIN "users" u ON u.id = lm.user_id
//           LEFT JOIN "user_predictions" up ON up.user_id = u.id
//           LEFT JOIN "predictions" p ON p.id = up."prediction_id"
//           WHERE lm.league_id = ${leagueId}::uuid
//             AND p."matchweek_id" = ${matchweekId}::uuid
//           GROUP BY u.id, u.username, u."display_name", u."avatar_url"
//           ORDER BY "totalPoints" DESC, "correctPicks" DESC;
//         `
//       : await this.prisma.$queryRaw<RawLeaderboardRow[]>`
//           SELECT 
//             u.id as "userId",
//             u.username,
//             u."display_name" as "displayName",
//             u."avatar_url" as "avatarUrl",
//             COALESCE(SUM(up."points_awarded"), 0) as "totalPoints",
//             COUNT(CASE WHEN up."is_correct" = true THEN 1 END) as "correctPicks",
//             COUNT(up.id) as "totalPicks"
//           FROM "league_members" lm
//           JOIN "users" u ON u.id = lm.user_id
//           LEFT JOIN "user_predictions" up ON up.user_id = u.id
//           WHERE lm.league_id = ${leagueId}::uuid
//           GROUP BY u.id, u.username, u."display_name", u."avatar_url"
//           ORDER BY "totalPoints" DESC, "correctPicks" DESC;
//         `;

//     // Convert BIGINT/string results from raw query into numbers for the client
//     return raw.map((row) => ({
//       userId: row.userId,
//       username: row.username,
//       displayName: row.displayName,
//       avatarUrl: row.avatarUrl,
//       totalPoints: Number(row.totalPoints),
//       correctPicks: Number(row.correctPicks),
//       totalPicks: Number(row.totalPicks),
//     }));
//   }
// }

import { Injectable } from '@nestjs/common';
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

  async execute(leagueId: string, matchweekId?: string): Promise<LeaderboardRow[]> {
    // 1. Get all league members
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

    // 2. Get all user predictions for these members
    //    (optionally filtered by matchweek)
    const userPredictions = await this.prisma.userPrediction.findMany({
      where: {
        userId: { in: members.map((m) => m.userId) },
        ...(matchweekId
          ? { prediction: { matchweekId } }
          : {}),
      },
      select: {
        userId: true,
        isCorrect: true,
        pointsAwarded: true,
      },
    });

    // 3. Aggregate in JavaScript (fast, safe, no BigInt serialization issues)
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

    // 4. Build the final leaderboard, sorted by points descending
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
        // Primary: total points descending
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        // Tiebreaker: correct picks descending
        if (b.correctPicks !== a.correctPicks) return b.correctPicks - a.correctPicks;
        // Final tiebreaker: username alphabetical
        return a.username.localeCompare(b.username);
      });
  }
}
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { compareCompetitionSlug } from '../../catalog/catalog.constants';
import { JOB_CATALOG } from '../../../jobs/job-catalog';
import {
  containsInsensitive,
  pageArgs,
  pageResult,
  type AdminListQuery,
} from './admin-list';

const RESOLUTION_QUEUE_WHERE: Prisma.PredictionWhereInput = {
  status: { in: ['OPEN', 'LOCKED'] },
  OR: [
    { resolutionType: 'MANUAL' },
    {
      resolutionType: { not: 'MANUAL' },
      match: { status: { in: ['FINISHED', 'UNRESOLVED'] } },
    },
  ],
};

@Injectable()
export class AdminConsoleService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    weekAgo.setHours(0, 0, 0, 0);

    const [
      users,
      openMatchweeks,
      liveRivalries,
      leagues,
      unresolvedPredictions,
      picks,
      matchweeks,
      latestRuns,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.matchweek.count({ where: { status: { in: ['UPCOMING', 'LIVE'] } } }),
      this.prisma.rivalry.count({ where: { status: 'ACTIVE' } }),
      this.prisma.league.count(),
      this.prisma.prediction.count({ where: RESOLUTION_QUEUE_WHERE }),
      this.prisma.userPrediction.findMany({
        where: { submittedAt: { gte: weekAgo } },
        select: { submittedAt: true },
      }),
      this.scoringMatchweeks(),
      this.latestJobRuns(),
    ]);

    const pickVolume = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(weekAgo);
      day.setDate(weekAgo.getDate() + index);
      const key = localDateKey(day);
      return {
        day: day.toLocaleDateString('en-GB', { weekday: 'short' }),
        date: key,
        picks: picks.filter((pick) => localDateKey(pick.submittedAt) === key).length,
      };
    });

    const scoring = matchweeks.map((week) => {
      const total = week.predictions.length;
      const resolved = week.predictions.filter((prediction) => prediction.status === 'RESOLVED').length;
      const voided = week.predictions.filter((prediction) => prediction.status === 'VOID').length;
      const waiting = total - resolved - voided;
      const scoreable = total - voided;
      return {
        week: `${week.competition.name} MW ${week.weekNumber}`,
        competition: week.competition.name,
        weekNumber: week.weekNumber,
        status: week.status,
        scored: scoreable === 0 ? 0 : Math.round((resolved / scoreable) * 100),
        resolved,
        waiting,
        voided,
        total,
      };
    });

    const jobs = JOB_CATALOG.map((job) => {
      const last = latestRuns.find((run) => run.job === job.name);
      return {
        name: job.label,
        slug: job.slug,
        schedule: job.schedule,
        lastRun: last?.finishedAt ?? last?.startedAt ?? null,
        status: last?.status ?? 'QUEUED',
      };
    });

    return {
      users,
      openMatchweeks,
      liveRivalries,
      leagues,
      unresolvedPredictions,
      pickVolume,
      scoring,
      jobs,
    };
  }

  private async latestJobRuns() {
    const runs = await Promise.all(
      JOB_CATALOG.map((job) =>
        this.prisma.jobRun.findFirst({
          where: { job: job.name },
          orderBy: { startedAt: 'desc' },
        }),
      ),
    );
    return runs.filter((run) => run != null);
  }

  private async scoringMatchweeks() {
    const competitions = (
      await this.prisma.competition.findMany({
        select: { id: true, slug: true },
      })
    ).sort((a, b) => compareCompetitionSlug(a.slug, b.slug));

    const include = {
      competition: { select: { name: true } },
      predictions: {
        where: { scope: 'CATALOG' as const },
        select: { status: true },
      },
    };

    const weeks = [];
    for (const competition of competitions) {
      const current =
        (await this.prisma.matchweek.findFirst({
          where: { competitionId: competition.id, status: 'LIVE' },
          orderBy: { deadline: 'desc' },
          include,
        })) ??
        (await this.prisma.matchweek.findFirst({
          where: { competitionId: competition.id, status: 'LOCKED' },
          orderBy: { deadline: 'desc' },
          include,
        }));
      const week =
        current ??
        (await this.prisma.matchweek.findFirst({
          where: { competitionId: competition.id, status: 'UPCOMING' },
          orderBy: { deadline: 'asc' },
          include,
        }));
      if (week) weeks.push(week);
    }
    return weeks;
  }

  async listUsers(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.UserWhereInput = {
      ...(query.status === 'active' ? { deletedAt: null } : {}),
      ...(query.status === 'deleted' || query.status === 'inactive' ? { deletedAt: { not: null } } : {}),
      ...(q
        ? {
            OR: [
              { displayName: q },
              { email: q },
              { username: q },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
        select: {
          id: true,
          displayName: true,
          email: true,
          username: true,
          deletedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        name: row.displayName,
        email: row.email,
        handle: row.username,
        status: row.deletedAt ? 'deleted' : 'active',
        joined: row.createdAt,
      })),
      total,
      query,
    );
  }

  async listFriendships(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.FriendshipWhereInput = q
      ? {
          OR: [
            { userA: { OR: [{ displayName: q }, { username: q }, { email: q }] } },
            { userB: { OR: [{ displayName: q }, { username: q }, { email: q }] } },
          ],
        }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.friendship.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
        include: {
          userA: { select: { displayName: true, username: true } },
          userB: { select: { displayName: true, username: true } },
        },
      }),
      this.prisma.friendship.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        from: row.userA.displayName,
        to: row.userB.displayName,
        status: 'accepted',
        createdAt: row.createdAt,
      })),
      total,
      query,
    );
  }

  async listCompetitions(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.CompetitionWhereInput = q
      ? { OR: [{ name: q }, { countryCode: q }] }
      : {};
    const rows = await this.prisma.competition.findMany({
      where,
      include: { seasons: { where: { isCurrent: true }, take: 1 } },
    });
    const sorted = rows.sort((a, b) => compareCompetitionSlug(a.slug, b.slug));
    const sliced = sorted.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);
    return pageResult(
      sliced.map((row, index) => ({
        id: row.id,
        name: row.name,
        country: row.countryCode,
        season: row.seasons[0]?.name ?? '—',
        order: (query.page - 1) * query.pageSize + index + 1,
      })),
      sorted.length,
      query,
    );
  }

  async listClubs(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.ClubWhereInput = {
      ...(q ? { OR: [{ name: q }, { shortName: q }] } : {}),
      ...(query.competitionId
        ? { seasons: { some: { season: { competitionId: query.competitionId, isCurrent: true } } } }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.club.findMany({
        where,
        orderBy: { name: 'asc' },
        ...pageArgs(query),
        include: {
          seasons: {
            where: { season: { isCurrent: true } },
            include: { season: { include: { competition: { select: { id: true, name: true } } } } },
            take: 1,
          },
        },
      }),
      this.prisma.club.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        shortName: row.shortName,
        competition: row.seasons[0]?.season.competition.name ?? '—',
        competitionId: row.seasons[0]?.season.competition.id ?? null,
      })),
      total,
      query,
    );
  }

  async listPlayers(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.PlayerWhereInput = {
      ...(q ? { OR: [{ name: q }, { shortName: q }, { position: q }] } : {}),
      ...(query.competitionId
        ? {
            clubs: {
              some: { season: { competitionId: query.competitionId, isCurrent: true } },
            },
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.player.findMany({
        where,
        orderBy: { name: 'asc' },
        ...pageArgs(query),
        include: {
          clubs: {
            where: { season: { isCurrent: true } },
            include: { club: { select: { name: true } } },
            take: 1,
          },
        },
      }),
      this.prisma.player.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        club: row.clubs[0]?.club.name ?? '—',
        position: row.position,
      })),
      total,
      query,
    );
  }

  async listMatchweeks(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const weekNumber = query.q && /^\d+$/.test(query.q) ? Number(query.q) : undefined;
    const where: Prisma.MatchweekWhereInput = {
      ...(query.status ? { status: query.status as Prisma.EnumMatchweekStatusFilter['equals'] } : {}),
      ...(query.competitionId ? { competitionId: query.competitionId } : {}),
      ...(q
        ? {
            OR: [
              { competition: { name: q } },
              { season: q },
              ...(weekNumber ? [{ weekNumber }] : []),
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.matchweek.findMany({
        where,
        orderBy: [{ deadline: 'desc' }],
        ...pageArgs(query),
        include: { competition: { select: { name: true } } },
      }),
      this.prisma.matchweek.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        name: `MW ${row.weekNumber}`,
        competition: row.competition.name,
        deadline: row.deadline,
        status: row.status,
      })),
      total,
      query,
    );
  }

  async listFixtures(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.MatchWhereInput = {
      ...(query.status ? { status: query.status as Prisma.EnumMatchStatusFilter['equals'] } : {}),
      ...(query.competitionId ? { matchweek: { competitionId: query.competitionId } } : {}),
      ...(q ? { OR: [{ homeTeam: q }, { awayTeam: q }] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.match.findMany({
        where,
        orderBy: { kickoff: 'desc' },
        ...pageArgs(query),
        include: { matchweek: { include: { competition: { select: { name: true } } } } },
      }),
      this.prisma.match.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        match: `${row.homeTeam} vs ${row.awayTeam}`,
        competition: row.matchweek.competition.name,
        kickoff: row.kickoff,
        status: row.status,
        score:
          row.homeScore == null || row.awayScore == null
            ? null
            : `${row.homeScore}–${row.awayScore}`,
      })),
      total,
      query,
    );
  }

  async listPredictions(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.PredictionWhereInput = {
      scope: 'CATALOG',
      ...(query.status ? { status: query.status as Prisma.EnumPredictionStatusFilter['equals'] } : {}),
      ...(query.competitionId ? { matchweek: { competitionId: query.competitionId } } : {}),
      ...(q
        ? {
            OR: [
              { question: q },
              { match: { homeTeam: q } },
              { match: { awayTeam: q } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.prediction.findMany({
        where,
        orderBy: { deadline: 'desc' },
        ...pageArgs(query),
        include: {
          match: { select: { homeTeam: true, awayTeam: true } },
          matchweek: { include: { competition: { select: { name: true } } } },
        },
      }),
      this.prisma.prediction.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        market: row.question,
        fixture: row.match ? `${row.match.homeTeam} vs ${row.match.awayTeam}` : row.matchweek.competition.name,
        mode: row.resolutionType,
        status: row.status,
      })),
      total,
      query,
    );
  }

  async listPicks(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const statusWhere: Prisma.UserPredictionWhereInput =
      query.status === 'pending'
        ? { isCorrect: null }
        : query.status === 'won'
          ? { isCorrect: true }
          : query.status === 'lost'
            ? { isCorrect: false }
            : {};
    const where: Prisma.UserPredictionWhereInput = {
      ...statusWhere,
      ...(q
        ? {
            OR: [
              { user: { displayName: q } },
              { user: { username: q } },
              { prediction: { question: q } },
              { selectedOption: q },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.userPrediction.findMany({
        where,
        orderBy: { submittedAt: 'desc' },
        ...pageArgs(query),
        include: {
          user: { select: { displayName: true, username: true } },
          prediction: { select: { question: true } },
        },
      }),
      this.prisma.userPrediction.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        user: row.user.displayName,
        handle: row.user.username,
        market: row.prediction.question,
        choice: row.selectedOption,
        status: row.isCorrect == null ? 'pending' : row.isCorrect ? 'won' : 'lost',
        submittedAt: row.submittedAt,
      })),
      total,
      query,
    );
  }

  async listResolution(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.PredictionWhereInput = {
      AND: [
        RESOLUTION_QUEUE_WHERE,
        query.status === 'manual' ? { resolutionType: 'MANUAL' } : {},
        query.status === 'unresolved' ? { resolutionType: { not: 'MANUAL' } } : {},
        q
          ? {
              OR: [
                { question: q },
                { match: { homeTeam: q } },
                { match: { awayTeam: q } },
              ],
            }
          : {},
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.prediction.findMany({
        where,
        orderBy: { deadline: 'asc' },
        ...pageArgs(query),
        include: {
          match: { select: { homeTeam: true, awayTeam: true, status: true } },
        },
      }),
      this.prisma.prediction.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        market: row.question,
        fixture: row.match ? `${row.match.homeTeam} vs ${row.match.awayTeam}` : 'Matchweek market',
        mode: row.resolutionType,
        status: row.resolutionType === 'MANUAL' ? 'manual' : 'unresolved',
        deadline: row.deadline,
        waitingMs: Date.now() - row.deadline.getTime(),
      })),
      total,
      query,
    );
  }

  async listRivalries(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const statusMap: Record<string, Prisma.EnumRivalryStatusFilter['equals']> = {
      pending: 'PENDING',
      live: 'ACTIVE',
      active: 'ACTIVE',
      closed: 'RESOLVED',
      resolved: 'RESOLVED',
      declined: 'DECLINED',
    };
    const where: Prisma.RivalryWhereInput = {
      ...(query.status && statusMap[query.status.toLowerCase()]
        ? { status: statusMap[query.status.toLowerCase()] }
        : query.status
          ? { status: query.status as Prisma.EnumRivalryStatusFilter['equals'] }
          : {}),
      ...(q
        ? {
            OR: [
              { creator: { displayName: q } },
              { opponent: { displayName: q } },
              { creator: { username: q } },
              { opponent: { username: q } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.rivalry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
        include: {
          creator: { select: { id: true, displayName: true } },
          opponent: { select: { id: true, displayName: true } },
          winner: { select: { displayName: true } },
          prediction: {
            select: {
              question: true,
              matchweek: {
                select: {
                  weekNumber: true,
                  competition: { select: { name: true } },
                },
              },
              userPicks: { select: { userId: true, isCorrect: true, pointsAwarded: true } },
            },
          },
        },
      }),
      this.prisma.rivalry.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => {
        const creatorPoints =
          row.prediction.userPicks.find((pick) => pick.userId === row.creator.id)?.pointsAwarded ?? 0;
        const opponentPoints =
          row.prediction.userPicks.find((pick) => pick.userId === row.opponent.id)?.pointsAwarded ?? 0;
        return {
          id: row.id,
          pair: `${row.creator.displayName} vs ${row.opponent.displayName}`,
          matchweek: `${row.prediction.matchweek.competition.name} MW ${row.prediction.matchweek.weekNumber}`,
          score: `${creatorPoints}–${opponentPoints}`,
          status: row.status,
          winner: row.winner?.displayName ?? null,
        };
      }),
      total,
      query,
    );
  }

  async listLeagues(query: AdminListQuery) {
    const q = containsInsensitive(query.q);
    const where: Prisma.LeagueWhereInput = q
      ? {
          OR: [{ name: q }, { owner: { displayName: q } }, { owner: { username: q } }],
        }
      : {};
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.league.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...pageArgs(query),
        include: {
          owner: { select: { displayName: true, username: true } },
          _count: { select: { members: true } },
        },
      }),
      this.prisma.league.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        owner: row.owner.displayName,
        members: row._count.members,
        type: row.type,
        createdAt: row.createdAt,
      })),
      total,
      query,
    );
  }

  async listJobs() {
    const latest = await this.latestJobRuns();
    return JOB_CATALOG.map((job) => {
      const last = latest.find((run) => run.job === job.name);
      return {
        id: job.slug,
        name: job.label,
        slug: job.slug,
        schedule: job.schedule,
        lastRun: last?.finishedAt ?? last?.startedAt ?? null,
        status: last?.status ?? 'QUEUED',
        trigger: last?.trigger ?? null,
        error: last?.error ?? null,
      };
    });
  }

  async listSyncRuns(query: AdminListQuery) {
    const where: Prisma.JobRunWhereInput = {
      job: 'CATALOG_SYNC',
      ...(query.status ? { status: query.status as Prisma.EnumJobRunStatusFilter['equals'] } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.jobRun.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        ...pageArgs(query),
      }),
      this.prisma.jobRun.count({ where }),
    ]);
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        source: 'Football feed',
        scope: 'Premier League + La Liga',
        started: row.startedAt,
        finished: row.finishedAt,
        status: row.status,
        trigger: row.trigger,
        summary: row.summary,
        error: row.error,
      })),
      total,
      query,
    );
  }
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

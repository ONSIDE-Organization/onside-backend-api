import { Injectable, Logger } from '@nestjs/common';
import { Match } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import {
  BzzoiroEvent,
  BzzoiroFixtureChange,
  SportsApiClient,
} from '../../../infra/sports-api/sports-api.client';
import {
  CATALOG_COMPETITIONS,
  FIRST_TEAM_PLAYED_WITHIN_DAYS,
  playerPhotoUrl,
  teamBadgeUrl,
} from '../catalog.constants';

@Injectable()
export class SyncCatalogUseCase {
  private readonly logger = new Logger(SyncCatalogUseCase.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sportsApi: SportsApiClient,
  ) {}

  async execute(): Promise<{ competitions: number; clubs: number; players: number; matches: number }> {
    let clubs = 0;
    let players = 0;
    let matches = 0;

    for (const target of CATALOG_COMPETITIONS) {
      const competition = await this.resolveCompetition(target);
      const seasonPayload = await this.sportsApi.getCurrentSeason(competition.externalId!);
      const season = await this.upsertSeason(competition.id, seasonPayload);

      const teams = await this.sportsApi.getTeams({
        leagueId: competition.externalId!,
        seasonId: season.externalId,
      });

      for (const team of teams) {
        const club = await this.upsertClub(team, target.countryCode);
        await this.prisma.competitionClub.upsert({
          where: { seasonId_clubId: { seasonId: season.id, clubId: club.id } },
          update: {},
          create: { seasonId: season.id, clubId: club.id },
        });
        clubs += 1;

        const squad = await this.sportsApi.getSquad(team.id, FIRST_TEAM_PLAYED_WITHIN_DAYS);
        for (const squadPlayer of squad.players ?? []) {
          await this.upsertSquadPlayer(club.id, season.id, squadPlayer);
          players += 1;
        }
      }

      const events = await this.sportsApi.getAllEvents({
        leagueId: competition.externalId!,
        seasonId: season.externalId,
      });

      for (const event of events) {
        await this.upsertMatch(event, competition.id, season.id, season.name);
        matches += 1;
      }

      await this.refreshMatchweekDeadlines(season.id);
      this.logger.log({
        msg: 'catalog-competition-synced',
        slug: target.slug,
        clubs: teams.length,
        matches: events.length,
      });
    }

    return {
      competitions: CATALOG_COMPETITIONS.length,
      clubs,
      players,
      matches,
    };
  }

  /**
   * Overnight catalog: full import when the catalog is empty or a new season starts,
   * otherwise refresh clubs, squads, and the full fixture list once.
   */
  async executeDaily(): Promise<{
    mode: 'full' | 'daily';
    competitions: number;
    clubs: number;
    players: number;
    matches: number;
  }> {
    const competitionCount = await this.prisma.competition.count();
    if (competitionCount === 0) {
      const result = await this.execute();
      return { mode: 'full', ...result };
    }

    for (const target of CATALOG_COMPETITIONS) {
      const competition = await this.prisma.competition.findUnique({
        where: { slug: target.slug },
      });
      if (!competition?.externalId) {
        const result = await this.execute();
        return { mode: 'full', ...result };
      }

      const seasonPayload = await this.sportsApi.getCurrentSeason(competition.externalId);
      const currentSeason = await this.prisma.season.findFirst({
        where: { competitionId: competition.id, isCurrent: true },
      });
      if (!currentSeason || currentSeason.externalId !== seasonPayload.id) {
        const result = await this.execute();
        return { mode: 'full', ...result };
      }
    }

    const result = await this.syncClubsSquadsAndFixtures();
    return { mode: 'daily', ...result };
  }

  /** Refreshes live scores, nearby fixtures, and kickoff/status changes without reloading squads. */
  async executeFixtures(): Promise<{ competitions: number; matches: number; skipped: boolean }> {
    const seasons = await this.currentCompetitionSeasons();
    if (seasons.length === 0) {
      return { competitions: 0, matches: 0, skipped: true };
    }

    const seen = new Set<number>();
    const touchedSeasons = new Set<string>();
    let matches = 0;

    const record = async (
      event: BzzoiroEvent,
      competitionId: string,
      season: { id: string; name: string },
    ) => {
      if (!event.id || seen.has(event.id)) return;
      seen.add(event.id);
      await this.upsertMatch(event, competitionId, season.id, season.name);
      touchedSeasons.add(season.id);
      matches += 1;
    };

    for (const entry of seasons) {
      const liveEvents = await this.sportsApi.getLiveEvents({
        leagueId: entry.competition.externalId!,
        seasonId: entry.season.externalId,
      });
      for (const liveEvent of liveEvents) {
        const event = liveEvent.id ? await this.sportsApi.getEvent(liveEvent.id) : liveEvent;
        await record(event, entry.competition.id, entry.season);
      }

      const windowEvents = await this.sportsApi.getEventsInRange({
        leagueId: entry.competition.externalId!,
        seasonId: entry.season.externalId,
        dateFrom: isoDate(daysFromNow(-1)),
        dateTo: isoDate(daysFromNow(2)),
      });
      for (const event of windowEvents) {
        await record(event, entry.competition.id, entry.season);
      }

      const staleMatches = await this.prisma.match.findMany({
        where: {
          matchweek: { seasonId: entry.season.id },
          OR: [
            { status: { in: ['LIVE', 'UNRESOLVED'] } },
            { status: 'UPCOMING', kickoff: { lte: new Date() } },
          ],
        },
        select: { externalId: true },
      });
      for (const match of staleMatches) {
        if (seen.has(match.externalId)) continue;
        const event = await this.sportsApi.getEvent(match.externalId);
        await record(event, entry.competition.id, entry.season);
      }
    }

    await this.applyFixtureChanges(seasons, record);

    for (const seasonId of touchedSeasons) {
      await this.refreshMatchweekDeadlines(seasonId);
    }

    this.logger.log({
      msg: 'fixture-window-synced',
      matches,
      skipped: matches === 0,
    });

    return {
      competitions: seasons.length,
      matches,
      skipped: matches === 0,
    };
  }

  private async syncClubsSquadsAndFixtures() {
    let clubs = 0;
    let players = 0;
    let matches = 0;

    for (const target of CATALOG_COMPETITIONS) {
      const competition = await this.resolveCompetition(target);
      const season = await this.prisma.season.findFirst({
        where: { competitionId: competition.id, isCurrent: true },
      });
      if (!season) continue;

      const teams = await this.sportsApi.getTeams({
        leagueId: competition.externalId!,
        seasonId: season.externalId,
      });

      for (const team of teams) {
        const club = await this.upsertClub(team, target.countryCode);
        await this.prisma.competitionClub.upsert({
          where: { seasonId_clubId: { seasonId: season.id, clubId: club.id } },
          update: {},
          create: { seasonId: season.id, clubId: club.id },
        });
        clubs += 1;

        const squad = await this.sportsApi.getSquad(team.id, FIRST_TEAM_PLAYED_WITHIN_DAYS);
        for (const squadPlayer of squad.players ?? []) {
          await this.upsertSquadPlayer(club.id, season.id, squadPlayer);
          players += 1;
        }
      }

      const events = await this.sportsApi.getAllEvents({
        leagueId: competition.externalId!,
        seasonId: season.externalId,
      });

      for (const event of events) {
        await this.upsertMatch(event, competition.id, season.id, season.name);
        matches += 1;
      }

      await this.refreshMatchweekDeadlines(season.id);
      this.logger.log({
        msg: 'catalog-daily-synced',
        slug: target.slug,
        clubs: teams.length,
        matches: events.length,
      });
    }

    return {
      competitions: CATALOG_COMPETITIONS.length,
      clubs,
      players,
      matches,
    };
  }

  private async currentCompetitionSeasons() {
    const rows = [];
    for (const target of CATALOG_COMPETITIONS) {
      const competition = await this.prisma.competition.findUnique({
        where: { slug: target.slug },
      });
      if (!competition?.externalId) continue;
      const season = await this.prisma.season.findFirst({
        where: { competitionId: competition.id, isCurrent: true },
      });
      if (!season) continue;
      rows.push({ competition, season });
    }
    return rows;
  }

  private async applyFixtureChanges(
    seasons: Array<{
      competition: { id: string; externalId: number | null };
      season: { id: string; name: string; externalId: number };
    }>,
    record: (
      event: BzzoiroEvent,
      competitionId: string,
      season: { id: string; name: string },
    ) => Promise<void>,
  ) {
    const state = await this.prisma.catalogSyncState.findUnique({
      where: { id: 'default' },
    });
    const fallbackSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    let since = state?.fixtureChangeCursor?.toISOString() ?? fallbackSince;
    let until = since;
    const byLeague = new Map(
      seasons
        .filter((entry) => entry.competition.externalId != null)
        .map((entry) => [entry.competition.externalId!, entry]),
    );

    while (true) {
      const page = await this.sportsApi.getFixtureChanges({
        since,
        change: 'kickoff,status',
        limit: 500,
      });
      until = page.until || until;

      for (const change of page.changes) {
        const entry = byLeague.get(change.league_id);
        if (!entry) continue;
        const event = await this.eventFromChange(change);
        await record(event, entry.competition.id, entry.season);
      }

      if (!page.truncated) break;
      const lastChanged = page.changes.at(-1)?.changed_at;
      if (!lastChanged || lastChanged === since) break;
      since = lastChanged;
    }

    await this.prisma.catalogSyncState.upsert({
      where: { id: 'default' },
      update: { fixtureChangeCursor: new Date(until) },
      create: { id: 'default', fixtureChangeCursor: new Date(until) },
    });
  }

  private async eventFromChange(change: BzzoiroFixtureChange) {
    return this.sportsApi.getEvent(change.event_id);
  }

  private async resolveCompetition(target: (typeof CATALOG_COMPETITIONS)[number]) {
    const existing = await this.prisma.competition.findUnique({
      where: { slug: target.slug },
    });
    if (existing?.externalId) {
      return existing;
    }

    const leagues = await this.sportsApi.getLeagues(target.country);
    const match = leagues.find((league) =>
      target.matchers.includes(league.name.trim().toLowerCase()),
    );
    if (!match) {
      throw new Error(`Could not resolve ${target.name} from Bzzoiro for ${target.country}`);
    }

    return this.prisma.competition.upsert({
      where: { slug: target.slug },
      update: {
        externalId: match.id,
        name: match.name,
        countryCode: target.countryCode,
      },
      create: {
        slug: target.slug,
        externalId: match.id,
        name: match.name,
        countryCode: target.countryCode,
      },
    });
  }

  private async upsertSeason(
    competitionId: string,
    payload: { id: number; name: string; year: number; start_date?: string | null; end_date?: string | null },
  ) {
    await this.prisma.season.updateMany({
      where: { competitionId, isCurrent: true, externalId: { not: payload.id } },
      data: { isCurrent: false },
    });

    return this.prisma.season.upsert({
      where: { externalId: payload.id },
      update: {
        competitionId,
        name: payload.name,
        year: payload.year,
        isCurrent: true,
        startDate: payload.start_date ? new Date(payload.start_date) : null,
        endDate: payload.end_date ? new Date(payload.end_date) : null,
      },
      create: {
        externalId: payload.id,
        competitionId,
        name: payload.name,
        year: payload.year,
        isCurrent: true,
        startDate: payload.start_date ? new Date(payload.start_date) : null,
        endDate: payload.end_date ? new Date(payload.end_date) : null,
      },
    });
  }

  private async upsertClub(
    team: { id: number; name: string; short_name?: string; country_code?: string },
    fallbackCountry: string,
  ) {
    return this.prisma.club.upsert({
      where: { externalId: team.id },
      update: {
        name: team.name,
        shortName: team.short_name || team.name,
        countryCode: team.country_code || fallbackCountry,
        badgeUrl: teamBadgeUrl(team.id),
      },
      create: {
        externalId: team.id,
        name: team.name,
        shortName: team.short_name || team.name,
        countryCode: team.country_code || fallbackCountry,
        badgeUrl: teamBadgeUrl(team.id),
      },
    });
  }

  private async upsertSquadPlayer(
    clubId: string,
    seasonId: string,
    squadPlayer: {
      id: number;
      name: string;
      short_name?: string;
      position?: string;
      jersey_number?: number | null;
      nationality?: string;
      date_of_birth?: string | null;
      availability?: string;
      injury_type?: string;
      injury_expected_return?: string | null;
      last_played_at?: string | null;
      apps_365d?: number;
    },
  ) {
    const player = await this.prisma.player.upsert({
      where: { externalId: squadPlayer.id },
      update: {
        name: squadPlayer.name,
        shortName: squadPlayer.short_name || squadPlayer.name,
        position: squadPlayer.position || '',
        nationality: squadPlayer.nationality || '',
        dateOfBirth: squadPlayer.date_of_birth ? new Date(squadPlayer.date_of_birth) : null,
        photoUrl: playerPhotoUrl(squadPlayer.id),
      },
      create: {
        externalId: squadPlayer.id,
        name: squadPlayer.name,
        shortName: squadPlayer.short_name || squadPlayer.name,
        position: squadPlayer.position || '',
        nationality: squadPlayer.nationality || '',
        dateOfBirth: squadPlayer.date_of_birth ? new Date(squadPlayer.date_of_birth) : null,
        photoUrl: playerPhotoUrl(squadPlayer.id),
      },
    });

    await this.prisma.clubPlayer.upsert({
      where: {
        clubId_playerId_seasonId: {
          clubId,
          playerId: player.id,
          seasonId,
        },
      },
      update: {
        jerseyNumber: squadPlayer.jersey_number ?? null,
        availability: squadPlayer.availability || 'available',
        injuryType: squadPlayer.injury_type || '',
        injuryExpectedReturn: squadPlayer.injury_expected_return
          ? new Date(squadPlayer.injury_expected_return)
          : null,
        lastPlayedAt: squadPlayer.last_played_at ? new Date(squadPlayer.last_played_at) : null,
        apps365d: squadPlayer.apps_365d ?? 0,
      },
      create: {
        clubId,
        playerId: player.id,
        seasonId,
        jerseyNumber: squadPlayer.jersey_number ?? null,
        availability: squadPlayer.availability || 'available',
        injuryType: squadPlayer.injury_type || '',
        injuryExpectedReturn: squadPlayer.injury_expected_return
          ? new Date(squadPlayer.injury_expected_return)
          : null,
        lastPlayedAt: squadPlayer.last_played_at ? new Date(squadPlayer.last_played_at) : null,
        apps365d: squadPlayer.apps_365d ?? 0,
      },
    });
  }

  private async upsertMatch(
    event: BzzoiroEvent,
    competitionId: string,
    seasonId: string,
    seasonName: string,
  ) {
    const weekNumber = event.round_number ?? 0;
    const kickoff = new Date(event.kickoff_at);
    const deadline = new Date(kickoff.getTime() - 60 * 60 * 1000);

    const homeClub = await this.ensureClubFromEvent(event.home);
    const awayClub = await this.ensureClubFromEvent(event.away);

    const matchweek = await this.prisma.matchweek.upsert({
      where: { seasonId_weekNumber: { seasonId, weekNumber } },
      update: {},
      create: {
        competitionId,
        seasonId,
        season: seasonName,
        weekNumber,
        deadline,
        status: 'UPCOMING',
      },
    });

    const match = await this.prisma.match.upsert({
      where: { externalId: event.id },
      update: {
        matchweekId: matchweek.id,
        homeClubId: homeClub.id,
        awayClubId: awayClub.id,
        homeTeam: homeClub.name,
        awayTeam: awayClub.name,
        kickoff,
        status: this.mapStatus(event.status),
        homeScore: event.score?.home ?? null,
        awayScore: event.score?.away ?? null,
        result: this.computeResult(event),
      },
      create: {
        externalId: event.id,
        matchweekId: matchweek.id,
        homeClubId: homeClub.id,
        awayClubId: awayClub.id,
        homeTeam: homeClub.name,
        awayTeam: awayClub.name,
        kickoff,
        status: this.mapStatus(event.status),
        homeScore: event.score?.home ?? null,
        awayScore: event.score?.away ?? null,
        result: this.computeResult(event),
      },
    });

    await this.createDefaultPrediction(match, matchweek.id, homeClub.id, awayClub.id);
  }

  private async ensureClubFromEvent(side: { id: number; name: string }) {
    if (!side?.id) {
      throw new Error(`Cannot upsert club without provider id (${side?.name ?? 'unknown'})`);
    }
    return this.prisma.club.upsert({
      where: { externalId: side.id },
      update: { name: side.name },
      create: {
        externalId: side.id,
        name: side.name,
        shortName: side.name,
        countryCode: '',
        badgeUrl: teamBadgeUrl(side.id),
      },
    });
  }

  private async createDefaultPrediction(
    match: Match,
    matchweekId: string,
    homeClubId: string,
    awayClubId: string,
  ) {
    const existing = await this.prisma.prediction.findFirst({
      where: { matchId: match.id, category: 'MATCHWEEK', scope: 'CATALOG' },
      include: { optionRows: true },
    });
    if (existing?.optionRows.length) return;

    const labels = [match.homeTeam, 'Draw', match.awayTeam];
    const prediction =
      existing ??
      (await this.prisma.prediction.create({
        data: {
          matchweekId,
          matchId: match.id,
          scope: 'CATALOG',
          category: 'MATCHWEEK',
          question: `Who wins ${match.homeTeam} vs ${match.awayTeam}?`,
          options: labels,
          resolutionType: 'AUTO_FIXTURE_RESULT',
          resolutionConfig: {
            resultToOptionKey: { HOME: 'HOME', DRAW: 'DRAW', AWAY: 'AWAY' },
          },
          pointsValue: 10,
          deadline: new Date(match.kickoff.getTime() - 60 * 60 * 1000),
        },
      }));

    await this.prisma.predictionOption.createMany({
      data: [
        { predictionId: prediction.id, label: match.homeTeam, sortOrder: 0, key: 'HOME', clubId: homeClubId },
        { predictionId: prediction.id, label: 'Draw', sortOrder: 1, key: 'DRAW' },
        { predictionId: prediction.id, label: match.awayTeam, sortOrder: 2, key: 'AWAY', clubId: awayClubId },
      ],
      skipDuplicates: true,
    });
  }

  private async refreshMatchweekDeadlines(seasonId: string) {
    const matchweeks = await this.prisma.matchweek.findMany({
      where: { seasonId },
      include: { matches: { select: { kickoff: true, status: true } } },
    });

    const now = new Date();
    for (const matchweek of matchweeks) {
      if (!matchweek.matches.length) continue;
      const earliest = matchweek.matches.reduce(
        (min, match) => (match.kickoff < min ? match.kickoff : min),
        matchweek.matches[0].kickoff,
      );
      const deadline = new Date(earliest.getTime() - 60 * 60 * 1000);
      const allFinished = matchweek.matches.every((match) => match.status === 'FINISHED');
      const anyLive = matchweek.matches.some((match) => match.status === 'LIVE');
      const status = allFinished ? 'FINISHED' : anyLive ? 'LIVE' : deadline <= now ? 'LOCKED' : 'UPCOMING';

      await this.prisma.matchweek.update({
        where: { id: matchweek.id },
        data: { deadline, status },
      });
    }
  }

  private mapStatus(
    status: string,
  ): 'UPCOMING' | 'LIVE' | 'FINISHED' | 'POSTPONED' | 'CANCELLED' | 'UNRESOLVED' {
    const map: Record<string, 'UPCOMING' | 'LIVE' | 'FINISHED' | 'POSTPONED' | 'CANCELLED' | 'UNRESOLVED'> = {
      upcoming: 'UPCOMING',
      live: 'LIVE',
      finished: 'FINISHED',
      postponed: 'POSTPONED',
      cancelled: 'CANCELLED',
      unresolved: 'UNRESOLVED',
    };
    return map[status] ?? 'UPCOMING';
  }

  private computeResult(event: BzzoiroEvent): string | null {
    if (event.status !== 'finished' || event.score?.home == null || event.score?.away == null) {
      return null;
    }
    if (event.score.home > event.score.away) return 'HOME';
    if (event.score.home < event.score.away) return 'AWAY';
    return 'DRAW';
  }
}

export type CatalogSyncResult = Awaited<ReturnType<SyncCatalogUseCase['execute']>>;

function daysFromNow(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

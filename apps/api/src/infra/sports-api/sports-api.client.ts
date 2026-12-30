import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';

export interface BzzoiroEvent {
  id: number;
  home: { id: number; name: string };
  away: { id: number; name: string };
  kickoff_at: string;
  status: 'upcoming' | 'live' | 'finished' | 'cancelled' | 'postponed' | 'unresolved';
  score: { home: number | null; away: number | null };
  round_number: number | null;
  season_id: number;
}

type RawBzzoiroEvent = Partial<BzzoiroEvent> & {
  home_team?: string;
  away_team?: string;
  home_team_id?: number;
  away_team_id?: number;
  event_date?: string;
  home_score?: number | null;
  away_score?: number | null;
  status?: string;
};

export interface BzzoiroEventsResponse {
  count: number;
  results: BzzoiroEvent[];
  next: string | null;
}

export interface BzzoiroLeague {
  id: number;
  name: string;
  country?: string;
  country_code?: string;
  is_women?: boolean;
}

export interface BzzoiroSeason {
  id: number;
  name: string;
  year: number;
  start_date?: string | null;
  end_date?: string | null;
  is_current?: boolean;
}

export interface BzzoiroTeam {
  id: number;
  name: string;
  short_name?: string;
  country?: string;
  country_code?: string;
}

export interface BzzoiroSquadPlayer {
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
}

export interface BzzoiroSquadResponse {
  team_id: number;
  count: number;
  players: BzzoiroSquadPlayer[];
}

export interface BzzoiroFixtureChange {
  change: string;
  changed_at: string;
  event_id: number;
  league_id: number;
  old_value?: string;
  new_value?: string;
}

export interface BzzoiroFixtureChangesResponse {
  since: string;
  until: string;
  count: number;
  truncated: boolean;
  changes: BzzoiroFixtureChange[];
}

interface Paginated<T> {
  count: number;
  results: T[];
  next: string | null;
}

@Injectable()
export class SportsApiClient {
  private readonly logger = new Logger(SportsApiClient.name);
  private readonly http: AxiosInstance;

  constructor(config: ConfigService) {
    const apiKey = config.getOrThrow<string>('sportsApi.key');
    const configuredBase = config.get<string>('sportsApi.baseUrl') ?? '';
    const baseUrl = configuredBase.includes('/api/v2')
      ? configuredBase
      : `${configuredBase.replace(/\/$/, '')}/api/v2`;

    this.http = axios.create({
      baseURL: baseUrl,
      timeout: 15_000,
      headers: {
        Authorization: `Token ${apiKey}`,
        Accept: 'application/json',
      },
    });
  }

  async getEvents(params: {
    dateFrom?: string;
    dateTo?: string;
    leagueId?: number;
    seasonId?: number;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<BzzoiroEventsResponse> {
    const { data } = await this.http.get<{
      count: number;
      results: RawBzzoiroEvent[];
      next: string | null;
    }>('/events/', {
      params: {
        date_from: params.dateFrom,
        date_to: params.dateTo,
        league_id: params.leagueId,
        season_id: params.seasonId,
        status: params.status,
        limit: params.limit ?? 50,
        offset: params.offset ?? 0,
      },
    });
    return {
      count: data.count,
      next: data.next,
      results: (data.results ?? []).map((event) => this.normalizeEvent(event)),
    };
  }

  async getAllEvents(params: {
    leagueId: number;
    seasonId: number;
  }): Promise<BzzoiroEvent[]> {
    return this.paginate((offset) =>
      this.getEvents({
        leagueId: params.leagueId,
        seasonId: params.seasonId,
        limit: 200,
        offset,
      }),
    );
  }

  async getEventsInRange(params: {
    leagueId: number;
    seasonId?: number;
    dateFrom: string;
    dateTo: string;
  }): Promise<BzzoiroEvent[]> {
    return this.paginate((offset) =>
      this.getEvents({
        leagueId: params.leagueId,
        seasonId: params.seasonId,
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
        limit: 200,
        offset,
      }),
    );
  }

  async getEvent(eventId: number): Promise<BzzoiroEvent> {
    const { data } = await this.http.get<RawBzzoiroEvent>(`/events/${eventId}/`);
    return this.normalizeEvent(data);
  }

  async getLiveEvents(params?: { leagueId?: number; seasonId?: number }): Promise<BzzoiroEvent[]> {
    const { data } = await this.http.get<{
      count?: number;
      results?: RawBzzoiroEvent[];
    }>('/events/live/', {
      params: {
        league_id: params?.leagueId,
        season_id: params?.seasonId,
      },
    });
    return (data.results ?? []).map((event) => this.normalizeEvent(event));
  }

  async getFixtureChanges(params: {
    since?: string;
    leagueId?: number;
    change?: string;
    limit?: number;
  }): Promise<BzzoiroFixtureChangesResponse> {
    const { data } = await this.http.get<BzzoiroFixtureChangesResponse>('/fixtures/changes/', {
      params: {
        since: params.since,
        league_id: params.leagueId,
        change: params.change ?? 'kickoff,status',
        limit: params.limit ?? 500,
      },
    });
    return {
      since: data.since,
      until: data.until,
      count: data.count ?? data.changes?.length ?? 0,
      truncated: Boolean(data.truncated),
      changes: data.changes ?? [],
    };
  }

  async getLeagues(country: string): Promise<BzzoiroLeague[]> {
    return this.paginate(async (offset) => {
      const { data } = await this.http.get<Paginated<BzzoiroLeague>>('/leagues/', {
        params: { country, is_women: false, limit: 200, offset },
      });
      return data;
    });
  }

  async getCurrentSeason(leagueId: number): Promise<BzzoiroSeason> {
    const { data } = await this.http.get<{ season: BzzoiroSeason | null } | BzzoiroSeason>(
      `/leagues/${leagueId}/season/`,
    );
    const season = data && typeof data === 'object' && 'season' in data ? data.season : (data as BzzoiroSeason);
    if (!season?.id) {
      throw new Error(`No current season returned for competition ${leagueId}`);
    }
    return season;
  }

  async getTeams(params: { leagueId: number; seasonId: number }): Promise<BzzoiroTeam[]> {
    return this.paginate(async (offset) => {
      const { data } = await this.http.get<Paginated<BzzoiroTeam>>('/teams/', {
        params: {
          league_id: params.leagueId,
          season_id: params.seasonId,
          gender: 'M',
          limit: 200,
          offset,
        },
      });
      return data;
    });
  }

  async getSquad(teamId: number, playedWithinDays = 90): Promise<BzzoiroSquadResponse> {
    const { data } = await this.http.get<BzzoiroSquadResponse>(`/teams/${teamId}/squad/`, {
      params: { played_within_days: playedWithinDays },
    });
    return data;
  }

  private normalizeEvent(event: RawBzzoiroEvent): BzzoiroEvent {
    const status = this.normalizeStatus(event.status);
    return {
      id: event.id!,
      home: event.home ?? {
        id: event.home_team_id ?? 0,
        name: event.home_team ?? 'Home',
      },
      away: event.away ?? {
        id: event.away_team_id ?? 0,
        name: event.away_team ?? 'Away',
      },
      kickoff_at: event.kickoff_at ?? event.event_date ?? new Date().toISOString(),
      status,
      score: event.score ?? {
        home: event.home_score ?? null,
        away: event.away_score ?? null,
      },
      round_number: event.round_number ?? null,
      season_id: event.season_id ?? 0,
    };
  }

  private normalizeStatus(
    status?: string,
  ): BzzoiroEvent['status'] {
    const value = (status ?? 'upcoming').toLowerCase();
    if (['notstarted', 'scheduled', 'upcoming', 'ns'].includes(value)) return 'upcoming';
    if (['inprogress', 'in_progress', 'live', '1h', '2h', 'ht'].includes(value)) return 'live';
    if (['finished', 'ft', 'aet', 'pen'].includes(value)) return 'finished';
    if (['postponed', 'pst'].includes(value)) return 'postponed';
    if (['cancelled', 'canceled', 'canc'].includes(value)) return 'cancelled';
    return 'unresolved';
  }

  private async paginate<T>(
    fetchPage: (offset: number) => Promise<Paginated<T>>,
  ): Promise<T[]> {
    const rows: T[] = [];
    let offset = 0;
    while (true) {
      const page = await fetchPage(offset);
      rows.push(...(page.results ?? []));
      if (!page.next || (page.results?.length ?? 0) === 0) {
        break;
      }
      offset += page.results.length;
    }
    return rows;
  }
}

import { CompetitionSlug } from '@prisma/client';

export const CATALOG_COMPETITIONS: Array<{
  slug: CompetitionSlug;
  country: string;
  countryCode: string;
  name: string;
  matchers: string[];
}> = [
  {
    slug: 'PREMIER_LEAGUE',
    country: 'England',
    countryCode: 'EN',
    name: 'Premier League',
    matchers: ['premier league', 'english premier league'],
  },
  {
    slug: 'LA_LIGA',
    country: 'Spain',
    countryCode: 'ES',
    name: 'La Liga',
    matchers: ['la liga', 'laliga', 'primera division', 'primera división'],
  },
];

export const FIRST_TEAM_PLAYED_WITHIN_DAYS = 90;

/** Predict tabs: Premier League first, then La Liga. */
export const COMPETITION_DISPLAY_ORDER: CompetitionSlug[] = CATALOG_COMPETITIONS.map(
  (competition) => competition.slug,
);

export function compareCompetitionSlug(a: string, b: string): number {
  const rank = (slug: string) => {
    const index = COMPETITION_DISPLAY_ORDER.indexOf(slug as CompetitionSlug);
    return index === -1 ? COMPETITION_DISPLAY_ORDER.length : index;
  };
  return rank(a) - rank(b);
}

export function teamBadgeUrl(externalId: number): string {
  return `https://sports.bzzoiro.com/img/team/${externalId}/`;
}

export function playerPhotoUrl(externalId: number): string {
  return `https://sports.bzzoiro.com/img/player/${externalId}/`;
}

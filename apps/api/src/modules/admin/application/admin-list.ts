export type AdminListQuery = {
  page: number;
  pageSize: number;
  q?: string;
  status?: string;
  competitionId?: string;
};

export type AdminListResult<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};

export function pageArgs(query: Pick<AdminListQuery, 'page' | 'pageSize'>) {
  return {
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
  };
}

export function pageResult<T>(
  items: T[],
  total: number,
  query: Pick<AdminListQuery, 'page' | 'pageSize'>,
): AdminListResult<T> {
  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
}

export function containsInsensitive(q?: string) {
  const value = q?.trim();
  if (!value) return undefined;
  return { contains: value, mode: 'insensitive' as const };
}

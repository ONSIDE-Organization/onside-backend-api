import type { JobName } from '@prisma/client';

export const JOB_CATALOG: Array<{
  name: JobName;
  slug: 'catalog-sync' | 'lock-predictions' | 'score-predictions';
  label: string;
  schedule: string;
}> = [
  {
    name: 'CATALOG_SYNC',
    slug: 'catalog-sync',
    label: 'Catalog sync',
    schedule: 'Every 6 hours',
  },
  {
    name: 'LOCK_PREDICTIONS',
    slug: 'lock-predictions',
    label: 'Lock predictions',
    schedule: 'Every 5 minutes',
  },
  {
    name: 'SCORE_PREDICTIONS',
    slug: 'score-predictions',
    label: 'Score predictions',
    schedule: 'Every 15 minutes',
  },
];

export function jobNameFromSlug(slug: string): JobName | undefined {
  return JOB_CATALOG.find((job) => job.slug === slug)?.name;
}

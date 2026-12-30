import { z } from 'zod';

export const adminListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  status: z.string().trim().max(40).optional(),
  competitionId: z.string().uuid().optional(),
});
export type AdminListQueryDto = z.infer<typeof adminListQuerySchema>;

export const resolvePredictionSchema = z.object({
  correctOptionId: z.string().uuid(),
});
export type ResolvePredictionDto = z.infer<typeof resolvePredictionSchema>;

export const adminJobNameSchema = z.enum([
  'catalog-sync',
  'fixture-sync',
  'lock-predictions',
  'score-predictions',
]);
export type AdminJobName = z.infer<typeof adminJobNameSchema>;

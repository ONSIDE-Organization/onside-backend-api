import { z } from 'zod';

export const resolveLeaguePredictionSchema = z.object({
  correctOptionId: z.string().uuid(),
});

export type ResolveLeaguePredictionDto = z.infer<typeof resolveLeaguePredictionSchema>;

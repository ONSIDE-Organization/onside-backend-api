import { z } from 'zod';

export const submitPicksSchema = z.object({
  matchweekId: z.string().uuid(),
  picks: z
    .array(
      z.object({
        predictionId: z.string().uuid(),
        selectedOptionId: z.string().uuid(),
      }),
    )
    .min(1, 'Must submit at least one pick'),
});

export type SubmitPicksDto = z.infer<typeof submitPicksSchema>;

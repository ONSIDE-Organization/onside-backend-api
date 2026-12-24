import { z } from 'zod';

export const acceptRivalrySchema = z.object({
  selectedOptionId: z.string().uuid(),
});

export type AcceptRivalryDto = z.infer<typeof acceptRivalrySchema>;

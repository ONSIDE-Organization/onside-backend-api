import { z } from 'zod';

export const searchUsersSchema = z.object({
  query: z.string().min(1, 'Search query is required').max(50),
});

export type SearchUsersDto = z.infer<typeof searchUsersSchema>;
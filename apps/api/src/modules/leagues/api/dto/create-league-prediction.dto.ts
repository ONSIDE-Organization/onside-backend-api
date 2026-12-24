import { z } from 'zod';

export const createLeaguePredictionSchema = z.object({
  leagueId: z.string().uuid().optional(),
  matchweekId: z.string().uuid(),
  category: z.enum(['TEAMS', 'GOALSCORERS', 'ASSISTS', 'MATCHWEEK', 'MANAGERS']),
  question: z.string().min(5).max(200),
  options: z.array(z.string().min(1).max(50)).min(2).max(6), // league: 2+ options
  pointsValue: z.number().int().min(1).max(100).default(10),
  deadline: z.string().datetime(), // ISO 8601
  resolutionType: z.enum(['AUTO_FIXTURE_RESULT', 'AUTO_PLAYER_STAT', 'AUTO_TEAM_STAT', 'MANUAL']),
  resolutionConfig: z.record(z.unknown()).optional(),
});

export type CreateLeaguePredictionDto = z.infer<typeof createLeaguePredictionSchema>;
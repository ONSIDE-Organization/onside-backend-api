import { CreateLeaguePredictionUseCase } from './create-league-prediction.use-case';
import { createPrismaMock, exceptionCode } from '../../../testing/prisma-mock';

describe('CreateLeaguePredictionUseCase', () => {
  const prisma = createPrismaMock();
  const useCase = new CreateLeaguePredictionUseCase(prisma as any);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-24T12:00:00.000Z'));
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));
  });

  afterEach(() => jest.useRealTimers());

  it('writes option rows and returns their ids', async () => {
    prisma.leagueMember.findUnique.mockResolvedValue({ id: 'mem' });
    prisma.matchweek.findUnique.mockResolvedValue({
      id: 'mw',
      deadline: new Date('2026-12-30T12:00:00.000Z'),
    });
    prisma.prediction.create.mockResolvedValue({ id: 'pred-1' });
    prisma.predictionOption.createMany.mockResolvedValue({ count: 2 });
    prisma.prediction.findUniqueOrThrow.mockResolvedValue({
      id: 'pred-1',
      matchweekId: 'mw',
      matchId: null,
      leagueId: 'lg',
      scope: 'PRIVATE_LEAGUE',
      category: 'TEAMS',
      question: 'Who wins the league?',
      options: ['Arsenal', 'Liverpool'],
      resolutionType: 'MANUAL',
      resolutionConfig: null,
      status: 'OPEN',
      correctOption: null,
      correctOptionId: null,
      pointsValue: 10,
      deadline: new Date('2026-12-29T12:00:00.000Z'),
      resolvedAt: null,
      createdAt: new Date(),
      optionRows: [
        { id: 'opt-a', label: 'Arsenal', key: 'CUSTOM', clubId: null, playerId: null, sortOrder: 0 },
        { id: 'opt-b', label: 'Liverpool', key: 'CUSTOM', clubId: null, playerId: null, sortOrder: 1 },
      ],
      league: { id: 'lg', name: 'Lads' },
      matchweek: { id: 'mw', weekNumber: 18, season: '2026/27' },
    });

    const created = await useCase.execute('user-1', {
      leagueId: 'lg',
      matchweekId: 'mw',
      category: 'TEAMS',
      question: 'Who wins the league?',
      options: ['Arsenal', 'Liverpool'],
      pointsValue: 10,
      deadline: '2026-12-29T12:00:00.000Z',
      resolutionType: 'MANUAL',
    });

    expect(created.options[0].id).toBe('opt-a');
    expect(prisma.prediction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ scope: 'PRIVATE_LEAGUE' }),
      }),
    );
  });

  it('rejects a deadline in the past', async () => {
    prisma.leagueMember.findUnique.mockResolvedValue({ id: 'mem' });
    prisma.matchweek.findUnique.mockResolvedValue({
      id: 'mw',
      deadline: new Date('2026-12-30T12:00:00.000Z'),
    });
    try {
      await useCase.execute('user-1', {
        leagueId: 'lg',
        matchweekId: 'mw',
        category: 'TEAMS',
        question: 'Who wins the league?',
        options: ['Arsenal', 'Liverpool'],
        pointsValue: 10,
        deadline: '2026-12-20T12:00:00.000Z',
        resolutionType: 'MANUAL',
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(exceptionCode(error)).toBe('DEADLINE_IN_PAST');
    }
  });
});

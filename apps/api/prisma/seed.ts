import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const daysFromNow = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000);

const simulateResult = () => {
  const home = Math.floor(Math.random() * 4);
  const away = Math.floor(Math.random() * 3);
  const result = home > away ? 'HOME' : home < away ? 'AWAY' : 'DRAW';
  return { home, away, result };
};

async function main() {
  console.log('🌱 Starting database seeding...');

  // ── 1. Clean ─────────────────────────────────────────────────
  console.log('🧹 Cleaning existing data...');
  await prisma.userPrediction.deleteMany();
  await prisma.rivalry.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.match.deleteMany();
  await prisma.matchweek.deleteMany();
  await prisma.leagueMember.deleteMany();
  await prisma.league.deleteMany();
  await prisma.friendship.deleteMany();
  await prisma.user.deleteMany();

  // ── 2. Users ─────────────────────────────────────────────────
  console.log('👤 Creating users...');
  const [goziem, alex, sarah] = await Promise.all([
    prisma.user.create({
      data: {
        firebaseUid: 'firebase_uid_goziem',
        email: 'goziem@example.com',
        username: 'goziem',
        displayName: 'Goziem Offer',
        avatarUrl: 'https://i.pravatar.cc/150?u=goziem',
      },
    }),
    prisma.user.create({
      data: {
        firebaseUid: 'firebase_uid_alex',
        email: 'alex@example.com',
        username: 'alex_football',
        displayName: 'Alex Smith',
        avatarUrl: 'https://i.pravatar.cc/150?u=alex',
      },
    }),
    prisma.user.create({
      data: {
        firebaseUid: 'firebase_uid_sarah',
        email: 'sarah@example.com',
        username: 'sarah_predicts',
        displayName: 'Sarah Jones',
        avatarUrl: 'https://i.pravatar.cc/150?u=sarah',
      },
    }),
  ]);

  // ── 3. Friendship (Goziem ↔ Alex) ────────────────────────────
  console.log('🤝 Creating friendships...');
  const [friendA, friendB] = [goziem.id, alex.id].sort();
  await prisma.friendship.create({ data: { userAId: friendA, userBId: friendB } });

  // ── 4. League ────────────────────────────────────────────────
  console.log('🏆 Creating league...');
  const league = await prisma.league.create({
    data: {
      ownerId: goziem.id,
      name: 'The Lads',
      inviteCode: 'ABC123',
      type: 'PRIVATE',
      members: {
        create: [{ userId: goziem.id }, { userId: alex.id }, { userId: sarah.id }],
      },
    },
  });

  // ── 5. Fixtures ──────────────────────────────────────────────
  const fixtureTemplates = [
    { home: 'Arsenal', away: 'Chelsea' },
    { home: 'Liverpool', away: 'Man City' },
    { home: 'Man United', away: 'Tottenham' },
    { home: 'Newcastle', away: 'Aston Villa' },
    { home: 'Brighton', away: 'West Ham' },
    { home: 'Everton', away: 'Fulham' },
    { home: 'Crystal Palace', away: 'Brentford' },
    { home: 'Wolves', away: 'Nottingham Forest' },
  ];

  let externalIdCounter = 1000;
  const matchweekIds: string[] = [];

  // ── 6. Matchweeks 1–6 ────────────────────────────────────────
  for (let week = 1; week <= 6; week++) {
    const isPast = week <= 4;
    const isActive = week === 5;

    let deadlineDate: Date;
    let kickoffDate: Date;

    if (isPast) {
      const weeksAgo = 5 - week;
      deadlineDate = daysFromNow(-weeksAgo * 7);
      kickoffDate = daysFromNow(-weeksAgo * 7 + 1);
    } else if (isActive) {
      deadlineDate = daysFromNow(7);
      kickoffDate = daysFromNow(8);
    } else {
      deadlineDate = daysFromNow(14);
      kickoffDate = daysFromNow(15);
    }

    console.log(`📅 Week ${week} (${isPast ? 'FINISHED' : isActive ? 'ACTIVE' : 'UPCOMING'})`);

    const matchweek = await prisma.matchweek.create({
      data: {
        season: '2024/25',
        weekNumber: week,
        deadline: deadlineDate,
        status: isPast ? 'FINISHED' : 'UPCOMING',
      },
    });
    matchweekIds.push(matchweek.id);

    // 3 matches per week
    for (let i = 0; i < 3; i++) {
      const template = fixtureTemplates[(week * 3 + i) % fixtureTemplates.length];
      const sim = isPast ? simulateResult() : null;

      const match = await prisma.match.create({
        data: {
          matchweekId: matchweek.id,
          externalId: externalIdCounter++,
          homeTeam: template.home,
          awayTeam: template.away,
          kickoff: kickoffDate,
          status: isPast ? 'FINISHED' : 'UPCOMING',
          homeScore: sim?.home ?? null,
          awayScore: sim?.away ?? null,
          result: sim?.result ?? null,
        },
      });

      const correctOption = isPast
        ? sim!.result === 'HOME'
          ? match.homeTeam
          : sim!.result === 'AWAY'
          ? match.awayTeam
          : 'Draw'
        : null;

      const prediction = await prisma.prediction.create({
        data: {
          matchweekId: matchweek.id,
          matchId: match.id,
          category: 'MATCHWEEK',
          question: `Who wins ${match.homeTeam} vs ${match.awayTeam}?`,
          options: [match.homeTeam, 'Draw', match.awayTeam],
          resolutionType: 'AUTO_FIXTURE_RESULT',
          status: isPast ? 'RESOLVED' : 'OPEN',
          correctOption,
          pointsValue: 10,
          deadline: deadlineDate,
          resolutionConfig: {
            resultToOption: {
              HOME: match.homeTeam,
              DRAW: 'Draw',
              AWAY: match.awayTeam,
            },
          },
        },
      });

      // picks: past = all, active = ~60%, future = none
      const shouldPick = (username: string) => {
        if (isPast) return true;
        if (isActive) return Math.random() > 0.4;
        return false;
      };

      for (const user of [goziem, alex, sarah]) {
        if (!shouldPick(user.username)) continue;

        const option = [match.homeTeam, 'Draw', match.awayTeam][Math.floor(Math.random() * 3)];
        const isCorrect = isPast ? option === correctOption : null;

        await prisma.userPrediction.create({
          data: {
            predictionId: prediction.id,
            userId: user.id,
            selectedOption: option,
            isCorrect,
            pointsAwarded: isPast ? (isCorrect ? 10 : 0) : null,
          },
        });
      }
    }
  }

  // ── 7. League-Scoped Predictions (M2 feature) ────────────────
  console.log('🏟️  Creating league-scoped predictions...');
  const activeWeekId = matchweekIds[4]; // Week 5
  const futureWeekId = matchweekIds[5]; // Week 6

  // League prediction on the active week (2+ options)
  await prisma.prediction.create({
    data: {
      matchweekId: activeWeekId,
      leagueId: league.id,
      category: 'TEAMS',
      question: 'Who wins the Premier League this season?',
      options: ['Arsenal', 'Liverpool', 'Man City', 'Other'],
      resolutionType: 'MANUAL',
      status: 'OPEN',
      pointsValue: 20,
      deadline: daysFromNow(7),
    },
  });

  // League prediction on the future week
  await prisma.prediction.create({
    data: {
      matchweekId: futureWeekId,
      leagueId: league.id,
      category: 'GOALSCORERS',
      question: 'Top scorer in the next gameweek?',
      options: ['Haaland', 'Salah', 'Isak', 'Watkins', 'Other'],
      resolutionType: 'MANUAL',
      status: 'OPEN',
      pointsValue: 15,
      deadline: daysFromNow(14),
    },
  });

  // ── 8. Rivalries ─────────────────────────────────────────────
  console.log('🤼 Creating rivalries...');

  // PENDING (Week 5)
  const pendingPrediction = await prisma.prediction.create({
    data: {
      matchweekId: activeWeekId,
      category: 'GOALSCORERS',
      question: 'Will Haaland score this weekend?',
      options: ['Yes', 'No'],
      resolutionType: 'MANUAL',
      status: 'OPEN',
      deadline: daysFromNow(5),
    },
  });

  await prisma.rivalry.create({
    data: {
      creatorId: goziem.id,
      opponentId: alex.id,
      predictionId: pendingPrediction.id,
      status: 'PENDING',
    },
  });

  await prisma.userPrediction.create({
    data: {
      userId: goziem.id,
      predictionId: pendingPrediction.id,
      selectedOption: 'Yes',
    },
  });

  // ACTIVE (Week 4)
  const activePrediction = await prisma.prediction.create({
    data: {
      matchweekId: matchweekIds[3],
      category: 'TEAMS',
      question: 'Will Arsenal finish in the top 4?',
      options: ['Yes', 'No'],
      resolutionType: 'MANUAL',
      status: 'LOCKED',
      deadline: daysFromNow(-3),
    },
  });

  await prisma.rivalry.create({
    data: {
      creatorId: alex.id,
      opponentId: sarah.id,
      predictionId: activePrediction.id,
      status: 'ACTIVE',
    },
  });

  await prisma.userPrediction.createMany({
    data: [
      { userId: alex.id, predictionId: activePrediction.id, selectedOption: 'Yes' },
      { userId: sarah.id, predictionId: activePrediction.id, selectedOption: 'No' },
    ],
  });

  // RESOLVED (Week 2)
  const resolvedPrediction = await prisma.prediction.findFirst({
    where: { matchweekId: matchweekIds[1], category: 'MATCHWEEK' },
  });

  if (resolvedPrediction) {
    const goziemPick = await prisma.userPrediction.findFirst({
      where: { predictionId: resolvedPrediction.id, userId: goziem.id },
    });

    if (goziemPick) {
      await prisma.rivalry.create({
        data: {
          creatorId: sarah.id,
          opponentId: goziem.id,
          predictionId: resolvedPrediction.id,
          status: 'RESOLVED',
          winnerId: goziemPick.isCorrect ? goziem.id : sarah.id,
          resolvedAt: daysFromNow(-14),
        },
      });
    }
  }

  console.log('✅ Seeding complete!');
  console.log(`   - 6 matchweeks (4 past, 1 active, 1 future)`);
  console.log(`   - ${externalIdCounter - 1000} matches + match predictions`);
  console.log(`   - 2 league-scoped predictions`);
  console.log(`   - 3 rivalries (PENDING, ACTIVE, RESOLVED)`);
  console.log(`   - 1 league (The Lads, invite ABC123) with 3 members`);
  console.log(`   - 1 friendship (Goziem ↔ Alex)`);
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
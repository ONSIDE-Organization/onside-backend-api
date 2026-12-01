// apps/api/prisma/seed.ts
import { PrismaClient, MatchweekStatus, MatchStatus, PredictionStatus } from '@prisma/client';

const prisma = new PrismaClient();

// Utility to get a date offset from today
const daysFromNow = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);

async function main() {
  console.log('🌱 Starting database seeding...');

  // ── 1. Clean existing data ─────────────────────────────────────
  console.log('🧹 Cleaning existing data...');
  await prisma.userPrediction.deleteMany();
  await prisma.rivalry.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.match.deleteMany();
  await prisma.matchweek.deleteMany();
  await prisma.leagueMember.deleteMany();
  await prisma.league.deleteMany();
  await prisma.user.deleteMany();

  // ── 2. Create Users ────────────────────────────────────────────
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

  // ── 3. Create League ───────────────────────────────────────────
  console.log('🏆 Creating league...');
  await prisma.league.create({
    data: {
      ownerId: goziem.id,
      name: 'The Lads',
      inviteCode: 'ABC123',
      type: 'PRIVATE',
      members: {
        create: [
          { userId: goziem.id },
          { userId: alex.id },
          { userId: sarah.id },
        ],
      },
    },
  });

  // ── 4. Fixture Data Template ───────────────────────────────────
  // We'll rotate through these fixtures for each week
  const fixtureTemplates = [
    { home: 'Arsenal', away: 'Chelsea' },
    { home: 'Liverpool', away: 'Man City' },
    { home: 'Man United', away: 'Tottenham' },
    { home: 'Newcastle', away: 'Aston Villa' },
    { home: 'Brighton', away: 'West Ham' },
  ];

  let externalIdCounter = 1000;

  // ── 5. Generate Matchweeks 1 to 13 ─────────────────────────────
  for (let week = 1; week <= 13; week++) {
    const isPast = week <= 10;
    const isActive = week === 11;
    
    // Determine timing based on the week
    // Past weeks: offset by negative days
    // Active week: deadline is 7 days from now
    // Future weeks: offset by positive days
    const weekOffset = week - 11; 
    const kickoffDate = daysFromNow(weekOffset * 7 + 1); // Matches occur 1 day after deadline logic
    const deadlineDate = isActive 
      ? daysFromNow(7) 
      : daysFromNow(weekOffset * 7);

    console.log(`📅 Creating Matchweek ${week} (${isPast ? 'FINISHED' : isActive ? 'ACTIVE' : 'UPCOMING'})...`);

    const matchweek = await prisma.matchweek.create({
      data: {
        season: '2024/25',
        weekNumber: week,
        deadline: deadlineDate,
        status: isPast ? 'FINISHED' : isActive ? 'UPCOMING' : 'UPCOMING',
      },
    });

    // Create 3 matches per week
    for (let i = 0; i < 3; i++) {
      const template = fixtureTemplates[(week + i) % fixtureTemplates.length];
      const matchExternalId = externalIdCounter++;
      
      // Past matches get simulated results
      let homeScore = null;
      let awayScore = null;
      let result = null;
      
      if (isPast) {
        homeScore = Math.floor(Math.random() * 4); // 0-3 goals
        awayScore = Math.floor(Math.random() * 3); // 0-2 goals
        result = homeScore > awayScore ? 'HOME' : homeScore < awayScore ? 'AWAY' : 'DRAW';
      }

      const match = await prisma.match.create({
        data: {
          matchweekId: matchweek.id,
          externalId: matchExternalId,
          homeTeam: template.home,
          awayTeam: template.away,
          kickoff: kickoffDate,
          status: isPast ? 'FINISHED' : 'UPCOMING',
          homeScore,
          awayScore,
          result,
        },
      });

      // Create the prediction for this match
      const prediction = await prisma.prediction.create({
        data: {
          matchweekId: matchweek.id,
          matchId: match.id,
          category: 'MATCHWEEK',
          question: `Who wins ${match.homeTeam} vs ${match.awayTeam}?`,
          options: [match.homeTeam, 'Draw', match.awayTeam],
          resolutionType: 'AUTO_FIXTURE_RESULT',
          status: isPast ? 'RESOLVED' : 'OPEN',
          correctOption: isPast ? (result === 'HOME' ? match.homeTeam : result === 'AWAY' ? match.awayTeam : 'Draw') : null,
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

      // Generate user picks for this prediction
      const picks = [
        { user: goziem, option: [match.homeTeam, 'Draw', match.awayTeam][Math.floor(Math.random() * 3)] },
        { user: alex, option: [match.homeTeam, 'Draw', match.awayTeam][Math.floor(Math.random() * 3)] },
        { user: sarah, option: [match.homeTeam, 'Draw', match.awayTeam][Math.floor(Math.random() * 3)] },
      ];

      for (const pick of picks) {
        // If the week is in the future, don't add user picks yet
        if (!isPast && !isActive) continue;
        
        // For the active week, let's leave some predictions empty so the frontend shows "pending"
        if (isActive && Math.random() > 0.5) continue;

        const isCorrect = isPast ? pick.option === prediction.correctOption : null;
        
        await prisma.userPrediction.create({
          data: {
            predictionId: prediction.id,
            userId: pick.user.id,
            selectedOption: pick.option,
            isCorrect,
            pointsAwarded: isCorrect ? 10 : isPast ? 0 : null,
          },
        });
      }
    }
  }

  // ── 6. Create a Season-Long Prediction (Active Week) ───────────
  console.log('🔮 Creating season-long prediction...');
  const activeMatchweek = await prisma.matchweek.findFirst({
    where: { weekNumber: 11 }
  });

  await prisma.prediction.create({
    data: {
      matchweekId: activeMatchweek!.id,
      category: 'TEAMS',
      question: 'Who wins the Premier League this season?',
      options: ['Arsenal', 'Liverpool', 'Man City', 'Other'],
      resolutionType: 'MANUAL',
      status: 'OPEN',
      deadline: daysFromNow(30),
    },
  });

  // ── 7. Create Rivalries ────────────────────────────────────────
  console.log('🤼 Creating rivalries...');
  
  // Rivalry 1: PENDING (Active Week)
  const rivalryPrediction1 = await prisma.prediction.create({
    data: {
      matchweekId: activeMatchweek!.id,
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
      predictionId: rivalryPrediction1.id,
      status: 'PENDING',
    },
  });

  await prisma.userPrediction.create({
    data: {
      userId: goziem.id,
      predictionId: rivalryPrediction1.id,
      selectedOption: 'Yes',
    },
  });

  // Rivalry 2: RESOLVED (Past Week)
  const resolvedMatchweek = await prisma.matchweek.findFirst({ where: { weekNumber: 9 } });
  const resolvedMatch = await prisma.match.findFirst({ where: { matchweekId: resolvedMatchweek!.id } });
  const resolvedPrediction = await prisma.prediction.findFirst({ where: { matchId: resolvedMatch!.id } });

  const resolvedRivalry = await prisma.rivalry.create({
    data: {
      creatorId: sarah.id,
      opponentId: goziem.id,
      predictionId: resolvedPrediction!.id,
      status: 'RESOLVED',
      resolvedAt: daysFromNow(-10),
    },
  });

  // Make Goziem win this rivalry
  const goziemPick = await prisma.userPrediction.findFirst({
    where: { predictionId: resolvedPrediction!.id, userId: goziem.id }
  });
  
  if (goziemPick?.isCorrect) {
    await prisma.rivalry.update({
      where: { id: resolvedRivalry.id },
      data: { winnerId: goziem.id }
    });
  } else if (resolvedRivalry) {
    await prisma.rivalry.update({
      where: { id: resolvedRivalry.id },
      data: { winnerId: sarah.id }
    });
  }

  console.log('✅ Seeding complete!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
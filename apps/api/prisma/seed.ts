import { PrismaClient } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { SportsApiClient } from '../src/infra/sports-api/sports-api.client';
import { SyncCatalogUseCase } from '../src/modules/catalog/application/sync-catalog.use-case';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { hashPassword } from '../src/common/crypto/password-hasher';
import {
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_NAME,
  SUPER_ADMIN_PASSWORD,
} from '../src/modules/admin/domain/admin.types';

const prisma = new PrismaClient();

async function upsertDemoUsers() {
  const users = [
    {
      firebaseUid: 'firebase_uid_goziem',
      email: 'goziem@example.com',
      username: 'goziem',
      displayName: 'Goziem Offer',
      avatarUrl: 'https://i.pravatar.cc/150?u=goziem',
    },
    {
      firebaseUid: 'firebase_uid_alex',
      email: 'alex@example.com',
      username: 'alex_football',
      displayName: 'Alex Smith',
      avatarUrl: 'https://i.pravatar.cc/150?u=alex',
    },
    {
      firebaseUid: 'firebase_uid_sarah',
      email: 'sarah@example.com',
      username: 'sarah_predicts',
      displayName: 'Sarah Jones',
      avatarUrl: 'https://i.pravatar.cc/150?u=sarah',
    },
  ];

  const created = [];
  for (const user of users) {
    created.push(
      await prisma.user.upsert({
        where: { username: user.username },
        update: {
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          email: user.email,
        },
        create: user,
      }),
    );
  }
  return created;
}

async function ensureDemoLeague(ownerId: string, memberIds: string[]) {
  const existing = await prisma.league.findUnique({ where: { inviteCode: 'ABC123' } });
  if (existing) return existing;
  return prisma.league.create({
    data: {
      ownerId,
      name: 'The Lads',
      inviteCode: 'ABC123',
      type: 'PRIVATE',
      members: {
        create: memberIds.map((userId) => ({ userId })),
      },
    },
  });
}

async function upsertSuperAdmin() {
  const email = SUPER_ADMIN_EMAIL.toLowerCase();
  const existing = await prisma.admin.findUnique({ where: { email } });
  if (existing) {
    await prisma.admin.update({
      where: { email },
      data: {
        name: SUPER_ADMIN_NAME,
        role: 'SUPER_ADMIN',
        isActive: true,
      },
    });
    console.log(`Super admin already present: ${email}`);
    return;
  }

  await prisma.admin.create({
    data: {
      email,
      name: SUPER_ADMIN_NAME,
      passwordHash: await hashPassword(SUPER_ADMIN_PASSWORD),
      role: 'SUPER_ADMIN',
    },
  });
  console.log(`Super admin created: ${email}`);
}

async function main() {
  console.log('Starting database seeding...');
  await upsertSuperAdmin();
  const [goziem, alex, sarah] = await upsertDemoUsers();

  const [friendA, friendB] = [goziem.id, alex.id].sort();
  await prisma.friendship.upsert({
    where: { userAId_userBId: { userAId: friendA, userBId: friendB } },
    update: {},
    create: { userAId: friendA, userBId: friendB },
  });

  await ensureDemoLeague(goziem.id, [goziem.id, alex.id, sarah.id]);

  if (!process.env.SPORTS_API_KEY) {
    console.log('SPORTS_API_KEY missing — skipped live catalog sync.');
    return;
  }

  const config = {
    getOrThrow: (key: string) => {
      if (key === 'sportsApi.key') return process.env.SPORTS_API_KEY;
      throw new Error(`Missing ${key}`);
    },
    get: (key: string) => {
      if (key === 'sportsApi.baseUrl') {
        return process.env.SPORTS_API_BASE_URL ?? 'https://sports.bzzoiro.com/api/v2';
      }
      return undefined;
    },
  } as unknown as ConfigService;

  const sportsApi = new SportsApiClient(config);
  const prismaService = prisma as unknown as PrismaService;
  const sync = new SyncCatalogUseCase(prismaService, sportsApi);
  const result = await sync.execute();
  console.log('Catalog sync complete', result);
}

main()
  .catch((e) => {
    console.error('Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';

@Injectable()
export class FriendshipService {
  private readonly logger = new Logger(FriendshipService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a friendship between two users.
   * Idempotent — safe to call multiple times for the same pair.
   * Stores users in canonical (sorted) order so we never have duplicates.
   */
  async createFriendship(userId1: string, userId2: string): Promise<void> {
    if (userId1 === userId2) return;

    const [userAId, userBId] = [userId1, userId2].sort();

    try {
      await this.prisma.friendship.upsert({
        where: { userAId_userBId: { userAId, userBId } },
        update: {}, // no-op if already exists
        create: { userAId, userBId },
      });
      this.logger.log({ msg: 'friendship-created', userAId, userBId });
    } catch (err) {
      // P2002 race condition — another request created it first. Ignore.
      this.logger.debug({ msg: 'friendship-already-exists', userAId, userBId });
    }
  }

  /**
   * Check if two users are friends.
   */
  async areFriends(userId1: string, userId2: string): Promise<boolean> {
    const [userAId, userBId] = [userId1, userId2].sort();
    const record = await this.prisma.friendship.findUnique({
      where: { userAId_userBId: { userAId, userBId } },
      select: { id: true },
    });
    return !!record;
  }

  /**
   * Get all friends for a user (as a list of users).
   */
  async getFriends(userId: string) {
    const friendships = await this.prisma.friendship.findMany({
      where: {
        OR: [{ userAId: userId }, { userBId: userId }],
      },
      include: {
        userA: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        userB: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
      },
    });

    // Return the *other* user from each friendship
    return friendships.map((f) => (f.userAId === userId ? f.userB : f.userA));
  }
}
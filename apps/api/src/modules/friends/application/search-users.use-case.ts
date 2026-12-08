import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { FriendshipService } from '../friendship.service';

@Injectable()
export class SearchUsersUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly friendshipService: FriendshipService,
  ) {}

  async execute(currentUserId: string, query: string) {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return { friends: [], exactMatch: null };
    }

    // 1. Get all friends (used as suggestions)
    const friends = await this.friendshipService.getFriends(currentUserId);

    // 2. Try exact username match on someone who isn't the current user
    const exactMatch = await this.prisma.user.findUnique({
      where: { username: normalized },
      select: { id: true, username: true, displayName: true, avatarUrl: true },
    });

    // Don't allow finding yourself
    const isSelf = exactMatch?.id === currentUserId;

    // Mark friends inside the suggestions list
    return {
      friends: friends.map((f) => ({
        ...f,
        isFriend: true,
      })),
      exactMatch: exactMatch && !isSelf
        ? {
            ...exactMatch,
            isFriend: friends.some((f) => f.id === exactMatch.id),
          }
        : null,
    };
  }
}
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';

@Injectable()
export class GetMyLeaguesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(userId: string) {
    return this.prisma.league.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      include: {
        _count: {
          select: { members: true },
        },
        owner: {
          select: { id: true, username: true, displayName: true },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }
}
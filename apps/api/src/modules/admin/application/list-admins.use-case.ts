import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { toPublicAdmin } from './admin.mapper';

@Injectable()
export class ListAdminsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute() {
    const admins = await this.prisma.admin.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
    return admins.map(toPublicAdmin);
  }
}

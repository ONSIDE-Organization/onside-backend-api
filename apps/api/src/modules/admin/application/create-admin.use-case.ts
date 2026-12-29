import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import { hashPassword } from '../../../common/crypto/password-hasher';
import { toPublicAdmin } from './admin.mapper';
import type { CreateAdminDto } from '../api/dto/admin.dto';

@Injectable()
export class CreateAdminUseCase {
  private readonly logger = new Logger(CreateAdminUseCase.name);

  constructor(private readonly prisma: PrismaService) {}

  async execute(dto: CreateAdminDto, createdById: string) {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await hashPassword(dto.password);

    try {
      const admin = await this.prisma.admin.create({
        data: {
          email,
          name: dto.name.trim(),
          passwordHash,
          role: 'ADMIN',
        },
      });

      this.logger.log({
        msg: 'admin-created',
        adminId: admin.id,
        createdById,
      });

      return toPublicAdmin(admin);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          status: 409,
          code: 'ADMIN_EMAIL_TAKEN',
          message: 'An admin with this email already exists.',
        });
      }
      throw error;
    }
  }
}

import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../../infra/prisma/prisma.service';
import type { AdminJwtPayload, AdminPrincipal } from '../domain/admin.types';

@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, 'admin-jwt') {
  private readonly logger = new Logger(AdminJwtStrategy.name);

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('jwt.secret'),
    });
  }

  async validate(payload: AdminJwtPayload): Promise<AdminPrincipal> {
    if (!payload?.sub || payload.typ !== 'admin') {
      throw new UnauthorizedException({
        status: 401,
        code: 'INVALID_TOKEN_PAYLOAD',
        message: 'Authentication required',
      });
    }

    const admin = await this.prisma.admin.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        tokenVersion: true,
      },
    });

    if (!admin || !admin.isActive) {
      this.logger.warn({ msg: 'token-for-inactive-admin', adminId: payload.sub });
      throw new UnauthorizedException({
        status: 401,
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Account no longer exists',
      });
    }

    const tokenVer = payload.ver ?? 0;
    if (tokenVer !== admin.tokenVersion) {
      throw new UnauthorizedException({
        status: 401,
        code: 'TOKEN_REVOKED',
        message: 'Session has been revoked. Please log in again.',
      });
    }

    return {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    };
  }
}

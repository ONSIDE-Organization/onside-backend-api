import {
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import type { AdminPrincipal } from '../domain/admin.types';

@Injectable()
export class AdminJwtAuthGuard extends AuthGuard('admin-jwt') {
  private readonly logger = new Logger(AdminJwtAuthGuard.name);

  handleRequest<TUser = AdminPrincipal>(
    err: Error | null,
    user: TUser | false,
    info: { message?: string } | undefined,
    context: ExecutionContext,
  ): TUser {
    if (err || !user) {
      const req = context
        .switchToHttp()
        .getRequest<Request & { correlationId?: string }>();

      this.logger.warn({
        correlationId: req.correlationId ?? null,
        path: req.originalUrl,
        method: req.method,
        reason: err?.message ?? info?.message ?? 'No admin attached',
      });

      throw new UnauthorizedException({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
    }

    return user;
  }
}

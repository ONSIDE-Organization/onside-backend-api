import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AdminPrincipal } from '../domain/admin.types';

export const CurrentAdmin = createParamDecorator(
  <K extends keyof AdminPrincipal>(
    field: K | undefined,
    ctx: ExecutionContext,
  ): AdminPrincipal | AdminPrincipal[K] | undefined => {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AdminPrincipal }>();
    const admin = req.user;
    if (!admin) return undefined;
    return field ? admin[field] : admin;
  },
);

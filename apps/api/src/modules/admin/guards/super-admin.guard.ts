import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { AdminPrincipal } from '../domain/admin.types';

@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & { user?: AdminPrincipal }>();
    if (req.user?.role !== 'SUPER_ADMIN') {
      throw new ForbiddenException({
        status: 403,
        code: 'SUPER_ADMIN_REQUIRED',
        message: 'Only a super admin can add admins.',
      });
    }
    return true;
  }
}

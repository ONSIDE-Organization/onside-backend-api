import type { AdminRole } from '@prisma/client';

export interface AdminPrincipal {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
}

export interface AdminJwtPayload {
  sub: string;
  typ: 'admin';
  role: AdminRole;
  ver?: number;
  iat?: number;
  exp?: number;
}

export const SUPER_ADMIN_EMAIL = 'onsidebginc@gmail.com';
export const SUPER_ADMIN_NAME = 'Onside Super Admin';
export const SUPER_ADMIN_PASSWORD = 'footypredict2026';

import type { Admin, AdminRole } from '@prisma/client';

export function toPublicAdmin(admin: Pick<Admin, 'id' | 'email' | 'name' | 'role' | 'isActive' | 'createdAt'>) {
  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role as AdminRole,
    isActive: admin.isActive,
    createdAt: admin.createdAt,
  };
}

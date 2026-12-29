import { z } from 'zod';

const passwordSchema = z.string().min(8, 'Password must be at least 8 characters').max(128);

export const adminLoginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(128),
});
export type AdminLoginDto = z.infer<typeof adminLoginSchema>;

export const createAdminSchema = z.object({
  email: z.string().trim().email().max(320),
  name: z.string().trim().min(1, 'Name is required').max(80),
  password: passwordSchema,
});
export type CreateAdminDto = z.infer<typeof createAdminSchema>;

export const changeAdminPasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });
export type ChangeAdminPasswordDto = z.infer<typeof changeAdminPasswordSchema>;

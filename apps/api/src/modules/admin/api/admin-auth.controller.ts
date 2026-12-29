import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { CurrentAdmin } from '../decorators/current-admin.decorator';
import { AdminJwtAuthGuard } from '../guards/admin-jwt-auth.guard';
import { AdminLoginUseCase } from '../application/admin-login.use-case';
import { AdminLogoutUseCase } from '../application/admin-logout.use-case';
import { ChangeAdminPasswordUseCase } from '../application/change-admin-password.use-case';
import { GetAdminMeUseCase } from '../application/get-admin-me.use-case';
import {
  adminLoginSchema,
  changeAdminPasswordSchema,
  type AdminLoginDto,
  type ChangeAdminPasswordDto,
} from './dto/admin.dto';
import type { AdminPrincipal } from '../domain/admin.types';

@ApiTags('Admin Auth')
@Public()
@Controller({ path: 'admin/auth', version: '1' })
export class AdminAuthController {
  constructor(
    private readonly login: AdminLoginUseCase,
    private readonly me: GetAdminMeUseCase,
    private readonly logout: AdminLogoutUseCase,
    private readonly changePassword: ChangeAdminPasswordUseCase,
  ) {}

  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Log in as a staff admin' })
  loginAdmin(@Body(new ZodValidationPipe(adminLoginSchema)) dto: AdminLoginDto) {
    return this.login.execute(dto.email, dto.password);
  }

  @Get('me')
  @UseGuards(AdminJwtAuthGuard)
  @ApiBearerAuth('onside-jwt')
  @ApiOperation({ summary: 'Get the signed-in admin' })
  getMe(@CurrentAdmin() admin: AdminPrincipal) {
    return this.me.execute(admin.id);
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AdminJwtAuthGuard)
  @ApiBearerAuth('onside-jwt')
  @ApiOperation({ summary: 'Invalidate the current admin session' })
  async logoutAdmin(@CurrentAdmin() admin: AdminPrincipal) {
    await this.logout.execute(admin.id);
  }

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(AdminJwtAuthGuard)
  @ApiBearerAuth('onside-jwt')
  @ApiOperation({ summary: 'Change the signed-in admin password' })
  changeAdminPassword(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body(new ZodValidationPipe(changeAdminPasswordSchema)) dto: ChangeAdminPasswordDto,
  ) {
    return this.changePassword.execute(admin.id, dto);
  }
}

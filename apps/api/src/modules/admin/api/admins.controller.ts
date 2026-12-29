import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { CurrentAdmin } from '../decorators/current-admin.decorator';
import { AdminJwtAuthGuard } from '../guards/admin-jwt-auth.guard';
import { SuperAdminGuard } from '../guards/super-admin.guard';
import { CreateAdminUseCase } from '../application/create-admin.use-case';
import { ListAdminsUseCase } from '../application/list-admins.use-case';
import { createAdminSchema, type CreateAdminDto } from './dto/admin.dto';
import type { AdminPrincipal } from '../domain/admin.types';

@ApiTags('Admins')
@Public()
@UseGuards(AdminJwtAuthGuard)
@ApiBearerAuth('onside-jwt')
@Controller({ path: 'admin/admins', version: '1' })
export class AdminsController {
  constructor(
    private readonly listAdmins: ListAdminsUseCase,
    private readonly createAdmin: CreateAdminUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List staff admins' })
  list() {
    return this.listAdmins.execute();
  }

  @Post()
  @HttpCode(201)
  @UseGuards(SuperAdminGuard)
  @ApiOperation({ summary: 'Create an admin. Super admin only.' })
  create(
    @CurrentAdmin() admin: AdminPrincipal,
    @Body(new ZodValidationPipe(createAdminSchema)) dto: CreateAdminDto,
  ) {
    return this.createAdmin.execute(dto, admin.id);
  }
}

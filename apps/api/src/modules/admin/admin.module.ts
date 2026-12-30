import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../infra/prisma/prisma.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ScoringModule } from '../scoring/scoring.module';
import { JobsModule } from '../../jobs/jobs.module';
import { AdminAuthController } from './api/admin-auth.controller';
import { AdminsController } from './api/admins.controller';
import { AdminConsoleController } from './api/admin-console.controller';
import { AdminLoginUseCase } from './application/admin-login.use-case';
import { AdminLogoutUseCase } from './application/admin-logout.use-case';
import { ChangeAdminPasswordUseCase } from './application/change-admin-password.use-case';
import { CreateAdminUseCase } from './application/create-admin.use-case';
import { GetAdminMeUseCase } from './application/get-admin-me.use-case';
import { ListAdminsUseCase } from './application/list-admins.use-case';
import { AdminConsoleService } from './application/admin-console.service';
import { AdminResolutionService } from './application/admin-resolution.service';
import { AdminJwtAuthGuard } from './guards/admin-jwt-auth.guard';
import { SuperAdminGuard } from './guards/super-admin.guard';
import { AdminJwtStrategy } from './infra/admin-jwt.strategy';

@Module({
  imports: [PassportModule, PrismaModule, CatalogModule, ScoringModule, JobsModule],
  controllers: [AdminAuthController, AdminsController, AdminConsoleController],
  providers: [
    AdminJwtStrategy,
    AdminJwtAuthGuard,
    SuperAdminGuard,
    AdminLoginUseCase,
    AdminLogoutUseCase,
    ChangeAdminPasswordUseCase,
    CreateAdminUseCase,
    GetAdminMeUseCase,
    ListAdminsUseCase,
    AdminConsoleService,
    AdminResolutionService,
  ],
})
export class AdminModule {}

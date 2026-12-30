import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { JobRunnerService } from '../../../jobs/job-runner.service';
import { jobNameFromSlug } from '../../../jobs/job-catalog';
import { CurrentAdmin } from '../decorators/current-admin.decorator';
import { AdminJwtAuthGuard } from '../guards/admin-jwt-auth.guard';
import { AdminConsoleService } from '../application/admin-console.service';
import { AdminResolutionService } from '../application/admin-resolution.service';
import {
  adminJobNameSchema,
  adminListQuerySchema,
  resolvePredictionSchema,
  type AdminListQueryDto,
  type ResolvePredictionDto,
} from './dto/admin-list.dto';
import type { AdminPrincipal } from '../domain/admin.types';

@ApiTags('Admin Console')
@Public()
@UseGuards(AdminJwtAuthGuard)
@ApiBearerAuth('onside-jwt')
@Controller({ path: 'admin', version: '1' })
export class AdminConsoleController {
  constructor(
    private readonly console: AdminConsoleService,
    private readonly resolution: AdminResolutionService,
    private readonly jobs: JobRunnerService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Admin overview KPIs and charts' })
  overview() {
    return this.console.overview();
  }

  @Get('users')
  listUsers(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listUsers(query);
  }

  @Get('friendships')
  listFriendships(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listFriendships(query);
  }

  @Get('competitions')
  listCompetitions(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listCompetitions(query);
  }

  @Get('clubs')
  listClubs(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listClubs(query);
  }

  @Get('players')
  listPlayers(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listPlayers(query);
  }

  @Get('matchweeks')
  listMatchweeks(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listMatchweeks(query);
  }

  @Get('fixtures')
  listFixtures(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listFixtures(query);
  }

  @Get('predictions')
  listPredictions(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listPredictions(query);
  }

  @Get('picks')
  listPicks(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listPicks(query);
  }

  @Get('resolution')
  listResolution(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listResolution(query);
  }

  @Get('resolution/:id')
  getResolution(@Param('id', ParseUUIDPipe) id: string) {
    return this.resolution.getOne(id);
  }

  @Post('resolution/:id/resolve')
  @HttpCode(200)
  resolvePrediction(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(resolvePredictionSchema)) dto: ResolvePredictionDto,
  ) {
    return this.resolution.resolve(id, dto.correctOptionId);
  }

  @Post('resolution/:id/void')
  @HttpCode(200)
  voidPrediction(@Param('id', ParseUUIDPipe) id: string) {
    return this.resolution.voidPrediction(id);
  }

  @Get('rivalries')
  listRivalries(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listRivalries(query);
  }

  @Get('leagues')
  listLeagues(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listLeagues(query);
  }

  @Get('jobs')
  listJobs() {
    return this.console.listJobs();
  }

  @Post('jobs/:name/run')
  @HttpCode(200)
  runJob(@Param('name') name: string, @CurrentAdmin() admin: AdminPrincipal) {
    const parsed = adminJobNameSchema.safeParse(name);
    if (!parsed.success) {
      throw new BadRequestException({
        status: 400,
        code: 'UNKNOWN_JOB',
        message: 'Unknown job.',
      });
    }
    const job = jobNameFromSlug(parsed.data);
    return this.jobs.run(job!, 'ADMIN', admin.id);
  }

  @Get('sync-runs')
  listSyncRuns(@Query(new ZodValidationPipe(adminListQuerySchema)) query: AdminListQueryDto) {
    return this.console.listSyncRuns(query);
  }

  @Post('sync')
  @HttpCode(200)
  runSync(@CurrentAdmin() admin: AdminPrincipal) {
    return this.jobs.run('CATALOG_SYNC', 'ADMIN', admin.id);
  }
}

import { ConflictException, Injectable, Logger } from '@nestjs/common';
import type { JobName, JobTrigger, Prisma } from '@prisma/client';
import { PrismaService } from '../infra/prisma/prisma.service';
import { SyncCatalogUseCase } from '../modules/catalog/application/sync-catalog.use-case';
import { LockPredictionsUseCase } from '../modules/predictions/application/lock-predictions.use-case';
import { ScorePredictionsUseCase } from '../modules/scoring/application/score-predictions.use-case';

@Injectable()
export class JobRunnerService {
  private readonly logger = new Logger(JobRunnerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly syncCatalog: SyncCatalogUseCase,
    private readonly lockPredictions: LockPredictionsUseCase,
    private readonly scorePredictions: ScorePredictionsUseCase,
  ) {}

  async run(job: JobName, trigger: JobTrigger, triggeredById?: string) {
    const catalogJobs: JobName[] = ['CATALOG_SYNC', 'FIXTURE_SYNC'];
    const running = await this.prisma.jobRun.findFirst({
      where: catalogJobs.includes(job)
        ? { job: { in: catalogJobs }, status: 'RUNNING' }
        : { job, status: 'RUNNING' },
      select: { id: true },
    });
    if (running) {
      throw new ConflictException({
        status: 409,
        code: 'JOB_ALREADY_RUNNING',
        message: 'This job is already running.',
      });
    }

    const started = await this.prisma.jobRun.create({
      data: {
        job,
        trigger,
        triggeredById,
        status: 'RUNNING',
      },
    });

    try {
      const summary = await this.execute(job, trigger);
      const finished = await this.prisma.jobRun.update({
        where: { id: started.id },
        data: {
          status: 'SUCCESS',
          finishedAt: new Date(),
          summary: summary as Prisma.InputJsonValue,
        },
      });
      this.logger.log({ msg: 'job-run-success', job, trigger, runId: finished.id });
      return finished;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Job failed';
      await this.prisma.jobRun.update({
        where: { id: started.id },
        data: {
          status: 'FAILED',
          finishedAt: new Date(),
          error: message,
        },
      });
      this.logger.error({ msg: 'job-run-failed', job, trigger, runId: started.id, error: message });
      throw error;
    }
  }

  private async execute(job: JobName, trigger: JobTrigger) {
    if (job === 'CATALOG_SYNC') {
      return trigger === 'CRON' ? this.syncCatalog.executeDaily() : this.syncCatalog.execute();
    }
    if (job === 'FIXTURE_SYNC') {
      return this.syncCatalog.executeFixtures();
    }
    if (job === 'LOCK_PREDICTIONS') {
      const locked = await this.lockPredictions.execute();
      return { locked };
    }
    const scored = await this.scorePredictions.executeBatch();
    return { scored };
  }
}

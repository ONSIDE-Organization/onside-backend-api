import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { JobRunnerService } from '../job-runner.service';

@Injectable()
export class LockPredictionsScheduler {
  private readonly logger = new Logger(LockPredictionsScheduler.name);

  constructor(private readonly jobs: JobRunnerService) {}

  @Cron('*/5 * * * *')
  async run(): Promise<void> {
    try {
      await this.jobs.run('LOCK_PREDICTIONS', 'CRON');
    } catch (error) {
      this.logger.error(
        'Failed to lock predictions',
        error instanceof Error ? error.stack : error,
      );
    }
  }
}

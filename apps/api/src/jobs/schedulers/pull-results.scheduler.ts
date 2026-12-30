import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { JobRunnerService } from '../job-runner.service';

@Injectable()
export class PullResultsScheduler {
  private readonly logger = new Logger(PullResultsScheduler.name);

  constructor(private readonly jobs: JobRunnerService) {}

  /** Live scores, nearby fixtures, and kickoff changes. Scoring depends on this landing first. */
  @Cron('*/5 * * * *')
  async syncResults(): Promise<void> {
    try {
      await this.jobs.run('FIXTURE_SYNC', 'CRON');
    } catch (error) {
      this.logger.error(
        'Failed to refresh fixtures from Bzzoiro',
        error instanceof Error ? error.stack : error,
      );
    }
  }
}

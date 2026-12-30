import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { JobRunnerService } from '../job-runner.service';

@Injectable()
export class PullFixturesScheduler {
  private readonly logger = new Logger(PullFixturesScheduler.name);

  constructor(private readonly jobs: JobRunnerService) {}

  /** Runs every 6 hours. Syncs EPL + La Liga catalog, squads, and fixtures. */
  @Cron('0 */6 * * *')
  async syncFixtures(): Promise<void> {
    this.logger.log('Starting catalog + fixture sync');
    try {
      await this.jobs.run('CATALOG_SYNC', 'CRON');
    } catch (error) {
      this.logger.error(
        'Failed to sync catalog from Bzzoiro',
        error instanceof Error ? error.stack : error,
      );
    }
  }
}

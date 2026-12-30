import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { JobRunnerService } from '../job-runner.service';

@Injectable()
export class PullFixturesScheduler {
  private readonly logger = new Logger(PullFixturesScheduler.name);

  constructor(private readonly jobs: JobRunnerService) {}

  /** Overnight catalog: clubs, squads, and a full fixture reconcile. New seasons trigger a full import. */
  @Cron('0 3 * * *')
  async syncFixtures(): Promise<void> {
    this.logger.log('Starting daily catalog sync');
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

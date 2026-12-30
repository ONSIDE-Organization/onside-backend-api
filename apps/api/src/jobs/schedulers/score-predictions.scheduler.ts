import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { JobRunnerService } from '../job-runner.service';

@Injectable()
export class ScorePredictionsScheduler {
  private readonly logger = new Logger(ScorePredictionsScheduler.name);

  constructor(private readonly jobs: JobRunnerService) {}

  /**
   * Runs every 15 minutes. Bzzoiro updates match results within
   * a few minutes of the final whistle. 15min cadence means
   * predictions resolve within ~20 minutes of match end.
   */
  @Cron('*/15 * * * *')
  async run(): Promise<void> {
    try {
      await this.jobs.run('SCORE_PREDICTIONS', 'CRON');
    } catch (error) {
      this.logger.error(
        'Failed to score predictions',
        error instanceof Error ? error.stack : error,
      );
    }
  }
}

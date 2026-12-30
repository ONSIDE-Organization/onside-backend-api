import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { JobRunnerService } from '../job-runner.service';

@Injectable()
export class ScorePredictionsScheduler {
  private readonly logger = new Logger(ScorePredictionsScheduler.name);

  constructor(private readonly jobs: JobRunnerService) {}

  /**
   * Runs one minute after each fixture refresh so finished matches
   * can be scored in the same cycle, usually within about 6 minutes of full time.
   */
  @Cron('1,6,11,16,21,26,31,36,41,46,51,56 * * * *')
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

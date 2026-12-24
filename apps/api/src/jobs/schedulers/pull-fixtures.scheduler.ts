import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SyncCatalogUseCase } from '../../modules/catalog/application/sync-catalog.use-case';

@Injectable()
export class PullFixturesScheduler {
  private readonly logger = new Logger(PullFixturesScheduler.name);
  private isRunning = false;

  constructor(private readonly syncCatalog: SyncCatalogUseCase) {}

  /** Runs every 6 hours. Syncs EPL + La Liga catalog, squads, and fixtures. */
  @Cron('0 */6 * * *')
  async syncFixtures(): Promise<void> {
    this.logger.log('Starting catalog + fixture sync');
    if (this.isRunning) {
      this.logger.warn('Sync already in progress, skipping');
      return;
    }
    this.isRunning = true;
    try {
      const result = await this.syncCatalog.execute();
      this.logger.log({ msg: 'catalog-sync-complete', ...result });
    } catch (error) {
      this.logger.error(
        'Failed to sync catalog from Bzzoiro',
        error instanceof Error ? error.stack : error,
      );
    } finally {
      this.isRunning = false;
    }
  }
}

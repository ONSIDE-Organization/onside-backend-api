import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { LockPredictionsUseCase } from '../../modules/predictions/application/lock-predictions.use-case';

@Injectable()
export class LockPredictionsScheduler {
  constructor(private readonly lockPredictions: LockPredictionsUseCase) {}

  @Cron('*/5 * * * *')
  async run(): Promise<void> {
    await this.lockPredictions.execute();
  }
}

import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../infra/prisma/prisma.module';
import { SportsApiModule } from '../infra/sports-api/sports-api.module';
import { ScoringModule } from '../modules/scoring/scoring.module';
import { CatalogModule } from '../modules/catalog/catalog.module';
import { LockPredictionsUseCase } from '../modules/predictions/application/lock-predictions.use-case';

import { PullFixturesScheduler } from './schedulers/pull-fixtures.scheduler';
import { PullResultsScheduler } from './schedulers/pull-results.scheduler';
import { ScorePredictionsScheduler } from './schedulers/score-predictions.scheduler';
import { LockPredictionsScheduler } from './schedulers/lock-predictions.scheduler';
import { JobRunnerService } from './job-runner.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    SportsApiModule,
    ScoringModule,
    CatalogModule,
  ],
  providers: [
    PullFixturesScheduler,
    PullResultsScheduler,
    ScorePredictionsScheduler,
    LockPredictionsScheduler,
    LockPredictionsUseCase,
    JobRunnerService,
  ],
  exports: [JobRunnerService, LockPredictionsUseCase],
})
export class JobsModule {}

import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module';
import { MatchweeksController } from './api/matchweeks.controller';
import { GetCurrentFixturesUseCase } from './application/get-current-fixtures.use-case';

@Module({
  imports: [PrismaModule],
  controllers: [MatchweeksController],
  providers: [GetCurrentFixturesUseCase],
})
export class MatchweeksModule {}

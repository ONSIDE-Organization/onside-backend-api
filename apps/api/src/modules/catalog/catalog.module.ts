import { Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module';
import { SportsApiModule } from '../../infra/sports-api/sports-api.module';
import { CatalogController } from './api/catalog.controller';
import { SyncCatalogUseCase } from './application/sync-catalog.use-case';
import { GetCompetitionsUseCase } from './application/get-competitions.use-case';
import { GetClubsUseCase } from './application/get-clubs.use-case';
import { GetClubDetailUseCase } from './application/get-club-detail.use-case';
import { GetPlayerUseCase } from './application/get-player.use-case';

@Module({
  imports: [PrismaModule, SportsApiModule],
  controllers: [CatalogController],
  providers: [
    SyncCatalogUseCase,
    GetCompetitionsUseCase,
    GetClubsUseCase,
    GetClubDetailUseCase,
    GetPlayerUseCase,
  ],
  exports: [SyncCatalogUseCase],
})
export class CatalogModule {}

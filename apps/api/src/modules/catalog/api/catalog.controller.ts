import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { GetCompetitionsUseCase } from '../application/get-competitions.use-case';
import { GetClubsUseCase } from '../application/get-clubs.use-case';
import { GetClubDetailUseCase } from '../application/get-club-detail.use-case';
import { GetPlayerUseCase } from '../application/get-player.use-case';

@ApiTags('Catalog')
@ApiBearerAuth('onside-jwt')
@Controller({ version: '1' })
export class CatalogController {
  constructor(
    private readonly getCompetitions: GetCompetitionsUseCase,
    private readonly getClubs: GetClubsUseCase,
    private readonly getClubDetail: GetClubDetailUseCase,
    private readonly getPlayer: GetPlayerUseCase,
  ) {}

  @Get('competitions')
  @ApiOperation({ summary: 'List supported football competitions' })
  listCompetitions() {
    return this.getCompetitions.execute();
  }

  @Get('clubs')
  @ApiOperation({ summary: 'List current-season clubs' })
  @ApiQuery({ name: 'competitionId', required: false })
  listClubs(@Query('competitionId') competitionId?: string) {
    return this.getClubs.execute(competitionId);
  }

  @Get('clubs/:id')
  @ApiOperation({ summary: 'Get a club and its current-season players' })
  getClub(@Param('id', ParseUUIDPipe) id: string) {
    return this.getClubDetail.execute(id);
  }

  @Get('players/:id')
  @ApiOperation({ summary: 'Get a player' })
  getOnePlayer(@Param('id', ParseUUIDPipe) id: string) {
    return this.getPlayer.execute(id);
  }
}

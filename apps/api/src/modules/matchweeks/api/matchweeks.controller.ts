import { Controller, Get, NotFoundException, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetCurrentFixturesUseCase } from '../application/get-current-fixtures.use-case';

@ApiTags('Matchweeks')
@ApiBearerAuth('onside-jwt')
@Controller({ path: 'fixtures', version: '1' })
export class MatchweeksController {
  constructor(private readonly getCurrentFixtures: GetCurrentFixturesUseCase) {}

  @Get('current')
  @ApiOperation({ summary: 'Get current fixtures split by competition' })
  getCurrentMatchweek() {
    return this.getCurrentFixtures.execute();
  }

  @Get('matchweek/:id')
  @ApiOperation({ summary: 'Get fixtures and catalog predictions for a matchweek' })
  async getMatchweek(@Param('id', ParseUUIDPipe) id: string) {
    const payload = await this.getCurrentFixtures.forMatchweek(id);
    if (!payload) {
      throw new NotFoundException({
        status: 404,
        code: 'MATCHWEEK_NOT_FOUND',
        message: 'Matchweek not found.',
      });
    }
    return payload;
  }
}

// // src/modules/leagues/api/leagues.controller.ts
import { Body, Controller, Get, Param, Post, Query, ParseUUIDPipe, UsePipes } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { CreateLeagueUseCase } from '../application/create-league.use-case';
import { JoinLeagueUseCase } from '../application/join-league.use-case';
import { GetLeaderboardUseCase } from '../application/get-leaderboard.use-case';
import { createLeagueSchema, joinLeagueSchema } from './dto/league.dto';
import type { CreateLeagueDto, JoinLeagueDto } from './dto/league.dto';
import { GetMyLeaguesUseCase } from '../application/get-my-leagues.use-case';
import { GetLeagueMembersUseCase } from '../application/get-league-members.use-case';
import { CreateLeaguePredictionUseCase } from '../application/create-league-prediction.use-case';
import { CreateLeaguePredictionDto, createLeaguePredictionSchema } from './dto/create-league-prediction.dto';
import { ResolveLeaguePredictionUseCase } from '../application/resolve-league-prediction.use-case';
import {
  ResolveLeaguePredictionDto,
  resolveLeaguePredictionSchema,
} from './dto/resolve-league-prediction.dto';

@ApiTags('Leagues')
@ApiBearerAuth('onside-jwt')
@Controller({ path: 'leagues', version: '1' })
export class LeaguesController {
  constructor(
    private readonly createLeague: CreateLeagueUseCase,
    private readonly joinLeague: JoinLeagueUseCase,
    private readonly getLeaderboard: GetLeaderboardUseCase,
    private readonly getMyLeagues: GetMyLeaguesUseCase,
    private readonly getLeagueMembers: GetLeagueMembersUseCase,
    private readonly createLeaguePrediction: CreateLeaguePredictionUseCase,
    private readonly resolveLeaguePrediction: ResolveLeaguePredictionUseCase,
  ) { }


  @Post()
  @ApiOperation({ summary: 'Create a private league' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: {
          type: 'string',
          example: 'My Private League',
          minLength: 3,
          maxLength: 50,
        },
      },
    },
  })
  // @UsePipes(new ZodValidationPipe(createLeagueSchema))
  async create(
    @CurrentUser() user: AuthUser,
    //@Body() dto: CreateLeagueDto,
    @Body(new ZodValidationPipe(createLeagueSchema)) dto: CreateLeagueDto,

  ) {
    return this.createLeague.execute(user.id, dto);
  }


  @Get('me')
  @ApiOperation({ summary: 'Get all leagues I belong to' })
  async getMyLeaguesForUser(@CurrentUser() user: AuthUser) {
    return this.getMyLeagues.execute(user.id);
  }

  @Post('join')
  // @UsePipes(new ZodValidationPipe(joinLeagueSchema))
  @ApiOperation({ summary: 'Join a league via invite code' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        inviteCode: {
          type: 'string',
          example: 'ABC123',
          description: 'League invitation code',
        },
      },
      required: ['inviteCode'],
    },
  })
  async join(
    @CurrentUser() user: AuthUser,
    //@Body() dto: JoinLeagueDto
    @Body(new ZodValidationPipe(joinLeagueSchema)) dto: JoinLeagueDto,

  ) {
    return this.joinLeague.execute(user.id, dto.inviteCode);
  }

  @Get(':leagueId/leaderboard')
  @ApiOperation({ summary: 'Get ranked scores for a league' })
  @ApiQuery({ name: 'matchweekId', required: false, description: 'Filter leaderboard by a specific matchweek' })
  async leaderboard(
    @CurrentUser() user: AuthUser,
    @Param('leagueId', ParseUUIDPipe) leagueId: string,
    @Query('matchweekId') matchweekId?: string,
  ) {
    return this.getLeaderboard.execute(user.id, leagueId, matchweekId);
  }

  // @Get(':id/members')
  // @ApiOperation({ summary: 'Get league members and their active picks' })
  // async members(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
  //   // Implementation pending
  //   return [];
  // }
  @Get(':id/members')
  @ApiOperation({ summary: 'Get league members and their active picks' })
  async members(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    return this.getLeagueMembers.execute(user.id, id); // <-- DELEGATE
  }

  @Post(':leagueId/predictions')
  @ApiOperation({ summary: 'Add a prediction to a league' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['matchweekId', 'category', 'question', 'options', 'deadline', 'resolutionType'],
      properties: {
        matchweekId: { type: 'string', format: 'uuid' },
        category: { type: 'string', enum: ['TEAMS', 'GOALSCORERS', 'ASSISTS', 'MATCHWEEK', 'MANAGERS'] },
        question: { type: 'string', example: 'Who wins the Premier League?' },
        options: { type: 'array', items: { type: 'string' }, example: ['Arsenal', 'Liverpool', 'Man City'] },
        pointsValue: { type: 'number', default: 10 },
        deadline: { type: 'string', format: 'date-time' },
        resolutionType: { type: 'string', enum: ['AUTO_FIXTURE_RESULT', 'AUTO_PLAYER_STAT', 'AUTO_TEAM_STAT', 'MANUAL'] },
        resolutionConfig: { type: 'object', nullable: true },
      },
    },
  })
  async addPrediction(
    @CurrentUser() user: AuthUser,
    @Param('leagueId', ParseUUIDPipe) leagueId: string,
    @Body(new ZodValidationPipe(createLeaguePredictionSchema))
    dto: Omit<CreateLeaguePredictionDto, 'leagueId'>,
  ) {
    return this.createLeaguePrediction.execute(user.id, { ...dto, leagueId });
  }

  @Post(':leagueId/predictions/:predictionId/resolve')
  @ApiOperation({ summary: 'Resolve a MANUAL league prediction' })
  async resolvePrediction(
    @CurrentUser() user: AuthUser,
    @Param('leagueId', ParseUUIDPipe) leagueId: string,
    @Param('predictionId', ParseUUIDPipe) predictionId: string,
    @Body(new ZodValidationPipe(resolveLeaguePredictionSchema))
    dto: ResolveLeaguePredictionDto,
  ) {
    return this.resolveLeaguePrediction.execute(
      user.id,
      leagueId,
      predictionId,
      dto.correctOptionId,
    );
  }

}
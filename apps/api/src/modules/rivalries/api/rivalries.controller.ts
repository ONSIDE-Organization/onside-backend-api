import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { CreateRivalryUseCase } from '../application/create-rivalry.use-case';
import { createRivalrySchema } from './dto/create-rivalry.dto';
import type { CreateRivalryDto } from './dto/create-rivalry.dto';
import { AcceptRivalryUseCase } from '../application/accept-rivalry.use-case';
import { GetRivalryDetailUseCase } from '../application/get-rivalry-detail.use-case';
import { DeclineRivalryUseCase } from '../application/decline-rivalry.use-case';
import { GetRivalriesUseCase } from '../application/get-rivalries.use-case';
import { acceptRivalrySchema } from './dto/accept-rivalry.dto';
import type { AcceptRivalryDto } from './dto/accept-rivalry.dto';

@ApiTags('Rivalries')
@ApiBearerAuth('onside-jwt')
@Controller({ path: 'rivalries', version: '1' })
export class RivalriesController {
  constructor(
    private readonly createRivalry: CreateRivalryUseCase,
    private readonly acceptRivalry: AcceptRivalryUseCase,
    private readonly getRivalries: GetRivalriesUseCase,
    private readonly getRivalryDetail: GetRivalryDetailUseCase,
    private readonly declineRivalry: DeclineRivalryUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all my rivalries' })
  @ApiQuery({ name: 'status', required: false, enum: ['ALL', 'LIVE', 'PENDING', 'SETTLED'] })
  async getMyRivalries(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
  ) {
    return this.getRivalries.execute(user.id, status);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new rivalry' })
  async createNewRivalry(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createRivalrySchema)) dto: CreateRivalryDto,
  ) {
    return this.createRivalry.execute(user.id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get single rivalry detail' })
  async getARivalryDetail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.getRivalryDetail.execute(user.id, id);
  }

  @Put(':id/accept')
  @ApiOperation({ summary: 'Accept a rivalry with a selected option id' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['selectedOptionId'],
      properties: { selectedOptionId: { type: 'string', format: 'uuid' } },
    },
  })
  async acceptNewRivalry(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(acceptRivalrySchema)) dto: AcceptRivalryDto,
  ) {
    return this.acceptRivalry.execute(user.id, id, dto);
  }

  @Put(':id/decline')
  @ApiOperation({ summary: 'Decline a rivalry' })
  async declineARivalry(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.declineRivalry.execute(user.id, id);
  }
}

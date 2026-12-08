import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../../common/decorators/current-user.decorator';
import { SearchUsersUseCase } from '../application/search-users.use-case';
import { FriendshipService } from '../friendship.service';

@ApiTags('Friends')
@ApiBearerAuth('onside-jwt')
@Controller({ path: 'friends', version: '1' })
export class FriendsController {
  constructor(
    private readonly searchUsers: SearchUsersUseCase,
    private readonly friendshipService: FriendshipService,
  ) {}

  @Get('search')
  @ApiOperation({ summary: 'Search for users to invite (exact username match + friend suggestions)' })
  @ApiQuery({ name: 'query', required: true, type: String, example: 'goziem' })
  async search(
    @CurrentUser() user: AuthUser,
    @Query('query') query: string,
  ) {
    return this.searchUsers.execute(user.id, query);
  }

  @Get()
  @ApiOperation({ summary: 'Get all my friends' })
  async getFriends(@CurrentUser() user: AuthUser) {
    return this.friendshipService.getFriends(user.id);
  }
}
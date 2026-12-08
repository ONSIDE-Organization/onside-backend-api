import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../infra/prisma/prisma.module';
import { FriendshipService } from './friendship.service';
import { SearchUsersUseCase } from './application/search-users.use-case';
import { FriendsController } from './api/friends.controller';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [FriendsController],
  providers: [FriendshipService, SearchUsersUseCase],
  exports: [FriendshipService],
})
export class FriendsModule {}
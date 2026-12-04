import { Module } from '@nestjs/common';
import { FriendService } from './friend.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FriendEntity } from './entities/friend.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { FriendPolicy } from './friend.policy.js';
import { FriendController } from './friend.controller.js';

@Module({
  imports: [TypeOrmModule.forFeature([FriendEntity, UserEntity])],
  controllers: [FriendController],
  providers: [FriendService, FriendPolicy],
  exports: [FriendService],
})
export class FriendModule {}

import { Module } from '@nestjs/common';
import { ConversationService } from './conversation.service.js';
import { ConversationEntity } from './entities/conversation.entity.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationMemberEntity } from './entities/conversation-member.entity.js';
import { ConversationPolicy } from './conversation.policy.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { FriendEntity } from '../friend/entities/friend.entity.js';
import { ConversationAccessService } from './conversation-access.service.js';
import { MessageEntity } from '../message/entities/message.entity.js';
import { ConversationController } from './conversation.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ConversationEntity,
      ConversationMemberEntity,
      UserEntity,
      FriendEntity,
      MessageEntity,
    ]),
  ],
  controllers: [ConversationController],
  providers: [
    ConversationService,
    ConversationAccessService,
    ConversationPolicy,
  ],

  exports: [ConversationService, ConversationAccessService],
})
export class ConversationModule {}

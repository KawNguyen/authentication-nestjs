import { Module } from '@nestjs/common';
import { MessageService } from './message.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageEntity } from './entities/message.entity.js';
import { MessagePolicy } from './message.policy.js';
import { ConversationModule } from '../conversation/conversation.module.js';
import { ConversationMemberEntity } from '../conversation/entities/conversation-member.entity.js';
import { MessageController } from './message.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([MessageEntity, ConversationMemberEntity]),
    ConversationModule,
  ],
  controllers: [MessageController],
  providers: [MessageService, MessagePolicy],
  exports: [MessageService],
})
export class MessageModule {}

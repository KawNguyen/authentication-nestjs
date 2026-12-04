import { Module } from '@nestjs/common';
import { ConversationGateway } from './conversation.gateway.js';
import { FriendGateway } from './friend.gateway.js';
import { MessageGateway } from './message.gateway.js';
import { OnlineGateway } from './online.gateway.js';
import { ConversationModule } from '../conversation/conversation.module.js';
import { MessageModule } from '../message/message.module.js';
import { FriendModule } from '../friend/friend.module.js';

@Module({
  imports: [ConversationModule, MessageModule, FriendModule],
  providers: [
    ConversationGateway,
    FriendGateway,
    MessageGateway,
    OnlineGateway,
  ],
})
export class RealTimeModule {}

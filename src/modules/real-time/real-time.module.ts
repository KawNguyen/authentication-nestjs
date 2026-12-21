import { Module } from '@nestjs/common';
import { CallGateway } from './call.gateway.js';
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
    CallGateway,
    FriendGateway,
    MessageGateway,
    OnlineGateway,
  ],
})
export class RealTimeModule {}

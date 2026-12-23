import { Module } from '@nestjs/common';
import { CallGateway } from './call.gateway.js';
import { ConversationGateway } from './conversation.gateway.js';
import { FriendGateway } from './friend.gateway.js';
import { MessageGateway } from './message.gateway.js';
import { OnlineGateway } from './online.gateway.js';
import { ConversationModule } from '../conversation/conversation.module.js';
import { MessageModule } from '../message/message.module.js';
import { FriendModule } from '../friend/friend.module.js';
import { GroupCallController } from './group-call.controller.js';
import { LiveKitCallService } from './livekit-call.service.js';

@Module({
  imports: [ConversationModule, MessageModule, FriendModule],
  controllers: [GroupCallController],
  providers: [
    ConversationGateway,
    CallGateway,
    LiveKitCallService,
    FriendGateway,
    MessageGateway,
    OnlineGateway,
  ],
})
export class RealTimeModule {}

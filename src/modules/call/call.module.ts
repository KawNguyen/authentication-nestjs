import { Module } from '@nestjs/common';
import { ConversationModule } from '../conversation/conversation.module.js';
import { MessageModule } from '../message/message.module.js';
import { CallGateway } from './call.gateway.js';
import { GroupCallController } from './group-call.controller.js';
import { LiveKitCallService } from './livekit-call.service.js';

@Module({
  imports: [ConversationModule, MessageModule],
  controllers: [GroupCallController],
  providers: [CallGateway, LiveKitCallService],
})
export class CallModule {}

import {
  Controller,
  ForbiddenException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { minutes, Throttle } from '@nestjs/throttler';
import { TypeConversation } from '../../common/enums/type-conversation.enum.js';
import { ConversationAccessService } from '../conversation/conversation-access.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { LiveKitCallService } from './livekit-call.service.js';

@Controller('conversations/:conversationId/calls')
export class GroupCallController {
  constructor(
    private readonly access: ConversationAccessService,
    private readonly liveKit: LiveKitCallService,
  ) {}

  @Post('token')
  @Can.Anyone()
  @Throttle({ default: { limit: 30, ttl: minutes(1) } })
  async createToken(
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @CurrentUser() user: UserEntity,
  ) {
    const membership = await this.access.getMembership(user.id, conversationId);
    if (!membership || membership.type !== TypeConversation.GROUP) {
      throw new ForbiddenException(
        'Only members of group conversations can join group calls.',
      );
    }

    return this.liveKit.createToken(conversationId, user);
  }
}

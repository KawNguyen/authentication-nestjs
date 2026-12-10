import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { CurrentUser } from '@nestjs/authentication';
import { minutes, Throttle } from '@nestjs/throttler';
import { UserEntity } from '../user/entities/user.entity.js';
import {
  CreateMessageDto,
  ListMessagesQueryDto,
  MarkReadBodyDto,
  UpdateMessageDto,
} from './dto/message.dto.js';
import { MessageService } from './message.service.js';

@Controller()
@Throttle({ default: { limit: 300, ttl: minutes(1) } })
export class MessageController {
  constructor(private readonly messages: MessageService) {}

  @Get('conversations/:conversationId/messages')
  @Can.Anyone()
  list(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Query() q: ListMessagesQueryDto,
  ) {
    return q.after
      ? this.messages.since(user, conversationId, q.after, q.limit)
      : this.messages.history(user, conversationId, q.before, q.limit);
  }

  @Post('conversations/:conversationId/messages')
  @Can.Anyone()
  send(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: CreateMessageDto,
  ) {
    return this.messages.create(user, { ...dto, conversationId });
  }

  @Post('conversations/:conversationId/read')
  @HttpCode(200)
  @Can.Anyone()
  markRead(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: MarkReadBodyDto,
  ) {
    return this.messages.markRead(user, conversationId, dto.messageId);
  }

  @Patch('messages/:messageId')
  @Can.Anyone()
  edit(
    @CurrentUser() user: UserEntity,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: UpdateMessageDto,
  ) {
    return this.messages.edit(user, messageId, dto.content);
  }

  @Delete('messages/:messageId')
  @HttpCode(204)
  @Can.Anyone()
  async remove(
    @CurrentUser() user: UserEntity,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ) {
    await this.messages.remove(user, messageId);
  }
}

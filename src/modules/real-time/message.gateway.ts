import { UseFilters } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { OnEvent } from '@nestjs/event-emitter';
import {
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import { Namespace } from 'socket.io';
import { AppEvents, type MessageEvent } from '../../common/events/app-event.js';
import { WsExceptionFilter } from '../../common/filters/ws-exception.filter.js';
import {
  SendMessageDto,
  UpdateMessageDto,
} from '../message/dto/message.dto.js';
import { MessageService } from '../message/message.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { chatConversationRoom } from './chat-rooms.js';
import { chatGatewayOptions } from './chat-gateway.options.js';

@UseFilters(WsExceptionFilter)
@Can.Anyone()
@WebSocketGateway(chatGatewayOptions)
export class MessageGateway {
  @WebSocketServer() private readonly server!: Namespace;

  constructor(private readonly message: MessageService) {}

  @SubscribeMessage('message.send')
  async sendMessage(
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: SendMessageDto,
  ) {
    return this.message.create(user, payload);
  }

  @SubscribeMessage('message.edit')
  async editMessage(
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: UpdateMessageDto & { messageId: string },
  ) {
    if (!isUUID(payload.messageId)) {
      return { ok: false, error: 'Invalid message id' };
    }
    return this.message.edit(user, payload.messageId, payload.content);
  }

  @SubscribeMessage('message.delete')
  async deleteMessage(
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: { messageId: string },
  ) {
    if (!isUUID(payload.messageId)) {
      return { ok: false, error: 'Invalid message id' };
    }
    return this.message.remove(user, payload.messageId);
  }

  @SubscribeMessage('message.history')
  async history(
    @CurrentUser() user: UserEntity,
    @MessageBody()
    payload: { conversationId: string; before?: string; limit?: number },
  ) {
    if (!isUUID(payload.conversationId)) {
      return { ok: false, error: 'Invalid conversation id' };
    }
    const before = payload.before ? new Date(payload.before) : undefined;
    return this.message.history(
      user,
      payload.conversationId,
      before,
      payload.limit,
    );
  }

  @OnEvent(AppEvents.MessageCreated)
  onMessageCreated(message: MessageEvent): void {
    this.server
      .to(chatConversationRoom(message.conversationId))
      .emit(AppEvents.MessageCreated, message);
  }

  @OnEvent(AppEvents.MessageUpdated)
  onMessageUpdated(message: MessageEvent): void {
    this.server
      .to(chatConversationRoom(message.conversationId))
      .emit(AppEvents.MessageUpdated, message);
  }

  @OnEvent(AppEvents.MessageDeleted)
  onMessageDeleted(payload: { conversationId: string; id: string }): void {
    this.server
      .to(chatConversationRoom(payload.conversationId))
      .emit(AppEvents.MessageDeleted, payload);
  }
}

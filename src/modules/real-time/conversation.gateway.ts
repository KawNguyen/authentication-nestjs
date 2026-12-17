import { UseFilters } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import { Namespace, Socket } from 'socket.io';
import {
  AppEvents,
  type ConversationUpdatedEvent,
  type MembersChangedEvent,
  type MessageEvent,
} from '../../common/events/app-event.js';
import { WsExceptionFilter } from '../../common/filters/ws-exception.filter.js';
import { ConversationAccessService } from '../conversation/conversation-access.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { chatConversationRoom, chatUserRoom } from './chat-rooms.js';
import { chatGatewayOptions } from './chat-gateway.options.js';

@UseFilters(WsExceptionFilter)
@Can.Anyone()
@WebSocketGateway(chatGatewayOptions)
export class ConversationGateway {
  @WebSocketServer() private readonly server!: Namespace;

  constructor(private readonly access: ConversationAccessService) {}

  @OnEvent(AppEvents.MessageCreated)
  onMessageCreated(message: MessageEvent): void {
    const payload: ConversationUpdatedEvent = {
      conversationId: message.conversationId,
      lastMessage: message,
    };
    this.server
      .to(chatConversationRoom(message.conversationId))
      .emit(AppEvents.ConversationUpdated, payload);
  }

  @SubscribeMessage('conversation.join')
  async joinConversation(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody('conversationId') conversationId: string,
  ) {
    if (typeof conversationId !== 'string' || !isUUID(conversationId)) {
      return { ok: false, error: 'Invalid conversation id' };
    }

    const membership = await this.access.getMembership(user.id, conversationId);
    if (!membership) {
      return { ok: false, error: 'Forbidden' };
    }

    await client.join(chatConversationRoom(conversationId));
    return { ok: true, conversationId };
  }

  @SubscribeMessage('conversation.leave')
  async leaveConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody('conversationId') conversationId: string,
  ) {
    if (typeof conversationId !== 'string') {
      return { ok: false, error: 'Invalid conversation id' };
    }

    await client.leave(chatConversationRoom(conversationId));
    return { ok: true, conversationId };
  }

  @SubscribeMessage('typing')
  typing(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody('conversationId') conversationId: string,
  ): void {
    const room = chatConversationRoom(conversationId);
    if (typeof conversationId !== 'string' || !client.rooms.has(room)) {
      return;
    }
    client.to(room).emit(AppEvents.Typing, {
      conversationId,
      user: { id: user.id, username: user.username, email: user.email },
    });
  }

  @OnEvent(AppEvents.MembersAdded)
  onMembersAdded(payload: MembersChangedEvent): void {
    const room = chatConversationRoom(payload.conversationId);
    for (const userId of payload.userIds) {
      this.server.in(chatUserRoom(userId)).socketsJoin(room);
    }
    this.server
      .to([room, ...payload.userIds.map(chatUserRoom)])
      .emit(AppEvents.MembersChanged, payload);
  }

  @OnEvent(AppEvents.MembersRemoved)
  onMembersRemoved(payload: MembersChangedEvent): void {
    const room = chatConversationRoom(payload.conversationId);
    this.server.to(room).emit(AppEvents.MembersChanged, payload);
    for (const userId of payload.userIds) {
      this.server.in(chatUserRoom(userId)).socketsLeave(room);
    }
  }
}

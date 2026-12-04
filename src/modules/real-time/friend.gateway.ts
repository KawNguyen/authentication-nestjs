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
import { Namespace } from 'socket.io';
import { AppEvents, type FriendEvent } from '../../common/events/app-event.js';
import { WsExceptionFilter } from '../../common/filters/ws-exception.filter.js';
import { FriendService } from '../friend/friend.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { chatUserRoom } from './chat-rooms.js';
import { chatGatewayOptions } from './chat-gateway.options.js';

@UseFilters(WsExceptionFilter)
@Can.Anyone()
@WebSocketGateway(chatGatewayOptions)
export class FriendGateway {
  @WebSocketServer() private readonly server!: Namespace;

  constructor(private readonly friend: FriendService) {}

  @SubscribeMessage('friend.request')
  async requestFriend(
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: { addresseeId: string },
  ) {
    return this.friend.request(user, payload.addresseeId);
  }

  @OnEvent(AppEvents.FriendRequested)
  onFriendRequested(friend: FriendEvent): void {
    this.server
      .to(chatUserRoom(friend.requesterId))
      .to(chatUserRoom(friend.addresseeId))
      .emit(AppEvents.FriendRequested, friend);
  }

  @OnEvent(AppEvents.FriendResponded)
  onFriendResponded(friend: FriendEvent): void {
    this.server
      .to(chatUserRoom(friend.requesterId))
      .to(chatUserRoom(friend.addresseeId))
      .emit(AppEvents.FriendResponded, friend);
  }

  @OnEvent(AppEvents.FriendDeleted)
  onFriendDeleted(friend: FriendEvent): void {
    this.server
      .to(chatUserRoom(friend.requesterId))
      .to(chatUserRoom(friend.addresseeId))
      .emit(AppEvents.FriendDeleted, friend);
  }
}

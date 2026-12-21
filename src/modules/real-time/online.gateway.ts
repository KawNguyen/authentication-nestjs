import { UnauthorizedException, UseFilters } from '@nestjs/common';
import { WsAuthenticator } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ConnectedSocket,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import type { IncomingMessage } from 'node:http';
import { Namespace, Socket } from 'socket.io';
import {
  AppEvents,
  type PresenceEvent,
} from '../../common/events/app-event.js';
import { WsExceptionFilter } from '../../common/filters/ws-exception.filter.js';
import { ConversationAccessService } from '../conversation/conversation-access.service.js';
import { FriendService } from '../friend/friend.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { chatConversationRoom, chatUserRoom } from './chat-rooms.js';
import { chatGatewayOptions } from './chat-gateway.options.js';

@UseFilters(WsExceptionFilter)
@Can.Anyone()
@WebSocketGateway(chatGatewayOptions)
export class OnlineGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() private readonly server!: Namespace;

  constructor(
    private readonly access: ConversationAccessService,
    private readonly friend: FriendService,
    private readonly wsAuth: WsAuthenticator,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const result = await this.wsAuth.authenticateConnection(
      client,
      client.handshake as unknown as IncomingMessage,
      { required: true },
    );

    if (!result) {
      return;
    }

    const user = result.user as UserEntity;
    client.data.user = user;

    const userRoom = chatUserRoom(user.id);
    const wasOnline =
      (await this.server.in(userRoom).fetchSockets()).length > 0;
    const conversationIds = await this.access.listConversationIds(user.id);
    await client.join([userRoom, ...conversationIds.map(chatConversationRoom)]);

    if (!wasOnline) {
      await this.broadcastPresence(user.id, true);
    }

    client.emit(AppEvents.PresenceReady);
    client.emit('call.ready');
    const friends = await this.friendsPresence(user.id);
    for (const friend of friends) {
      if (friend.online) {
        client.emit(AppEvents.PresenceChanged, {
          userId: friend.userId,
          online: true,
        });
      }
    }
  }

  async handleDisconnect(client: Socket): Promise<void> {
    const user = client.data.user as UserEntity | undefined;
    client.data.user = undefined;

    if (!user) {
      return;
    }

    const remainingSockets = await this.server
      .in(chatUserRoom(user.id))
      .fetchSockets();
    if (remainingSockets.length === 0) {
      await this.broadcastPresence(user.id, false);
    }
  }

  @SubscribeMessage('online.friends')
  async getFriendsOnline(@ConnectedSocket() client: Socket) {
    const user = client.data.user as UserEntity | undefined;
    if (!user) {
      throw new UnauthorizedException('Socket is not authenticated');
    }

    return this.friendsPresence(user.id);
  }

  private async friendsPresence(userId: string) {
    const friendIds = await this.friend.acceptedFriendIds(userId);
    if (friendIds.length === 0) {
      return [];
    }

    const friendRooms = friendIds.map(chatUserRoom);
    const sockets = await this.server.in(friendRooms).fetchSockets();
    const onlineRooms = new Set(sockets.flatMap((socket) => [...socket.rooms]));

    return friendIds.map((userId) => ({
      userId,
      online: onlineRooms.has(chatUserRoom(userId)),
    }));
  }

  private async broadcastPresence(
    userId: string,
    online: boolean,
  ): Promise<void> {
    const friendIds = await this.friend.acceptedFriendIds(userId);
    if (friendIds.length === 0) {
      return;
    }

    const payload: PresenceEvent = { userId, online };
    this.server
      .to(friendIds.map(chatUserRoom))
      .emit(AppEvents.PresenceChanged, payload);
  }
}
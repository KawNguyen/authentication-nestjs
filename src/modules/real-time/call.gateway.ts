import { UseFilters } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import { Namespace, Socket } from 'socket.io';
import { TypeConversation } from '../../common/enums/type-conversation.enum.js';
import { WsExceptionFilter } from '../../common/filters/ws-exception.filter.js';
import { ConversationAccessService } from '../conversation/conversation-access.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { chatConversationRoom, chatUserRoom } from './chat-rooms.js';
import { chatGatewayOptions } from './chat-gateway.options.js';

type CallDescription = {
  type: 'offer' | 'answer';
  sdp: string;
};

type CallCandidate = {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
};
type CallType = 'audio' | 'video';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isCallDescription = (
  value: unknown,
  expectedType: CallDescription['type'],
): value is CallDescription =>
  isRecord(value) &&
  value.type === expectedType &&
  typeof value.sdp === 'string' &&
  value.sdp.length > 0 &&
  value.sdp.length <= 65_536;

const isCallCandidate = (value: unknown): value is CallCandidate =>
  isRecord(value) &&
  typeof value.candidate === 'string' &&
  value.candidate.length > 0 &&
  value.candidate.length <= 2_048 &&
  (value.sdpMid === undefined ||
    value.sdpMid === null ||
    typeof value.sdpMid === 'string') &&
  (value.sdpMLineIndex === undefined ||
    value.sdpMLineIndex === null ||
    typeof value.sdpMLineIndex === 'number') &&
  (value.usernameFragment === undefined ||
    value.usernameFragment === null ||
    typeof value.usernameFragment === 'string');

const isCallType = (value: unknown): value is CallType =>
  value === 'audio' || value === 'video';

const RING_TIMEOUT_MS = 30_000;
const MAX_CANDIDATES = 50;

type Session = {
  callerId: string;
  callerSocketId: string;
  calleeSocketId?: string; // có giá trị = đã bắt máy
  invite: Record<string, unknown>;
  candidates: CallCandidate[];
  timer: NodeJS.Timeout;
};

@UseFilters(WsExceptionFilter)
@Can.Anyone()
@WebSocketGateway(chatGatewayOptions)
export class CallGateway implements OnGatewayDisconnect {
  @WebSocketServer() private readonly server!: Namespace;
  // Chỉ đúng khi chạy 1 instance; nhiều instance thì chuyển sang Redis
  private readonly sessions = new Map<string, Session>();

  constructor(private readonly access: ConversationAccessService) {}

  @SubscribeMessage('call.invite')
  async invite(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    if (
      !id ||
      !isRecord(payload) ||
      (payload.callType !== undefined && !isCallType(payload.callType)) ||
      !isCallDescription(payload.description, 'offer')
    ) {
      return { ok: false, error: 'Invalid call offer' };
    }

    const membership = await this.access.getMembership(user.id, id);
    if (!membership || membership.type !== TypeConversation.DIRECT) {
      return {
        ok: false,
        error: 'Video calls are only available in direct chats',
      };
    }
    if (!client.connected) return { ok: false, error: 'Disconnected' };
    if (this.sessions.has(id)) {
      return { ok: false, error: 'A call is already in progress' };
    }

    const invite = {
      conversationId: id,
      callType: isCallType(payload.callType) ? payload.callType : 'video',
      fromUserId: user.id,
      fromUser: {
        id: user.id,
        username: user.username,
        avatarUrl: user.avatarUrl,
      },
      description: payload.description,
    };
    this.sessions.set(id, {
      callerId: user.id,
      callerSocketId: client.id,
      invite,
      candidates: [],
      timer: setTimeout(
        () => this.finish(id, 'call.ended', undefined, 'timeout'),
        RING_TIMEOUT_MS,
      ),
    });
    client
      .to(chatConversationRoom(id))
      .except(chatUserRoom(user.id))
      .emit('call.incoming', invite);
    return { ok: true };
  }

  @SubscribeMessage('call.sync')
  sync(@ConnectedSocket() client: Socket, @CurrentUser() user: UserEntity) {
    const calls = [...this.sessions]
      .filter(
        ([id, session]) =>
          !session.calleeSocketId &&
          session.callerId !== user.id &&
          client.rooms.has(chatConversationRoom(id)),
      )
      .map(([, session]) => ({
        ...session.invite,
        candidates: session.candidates,
      }));
    return { ok: true, calls };
  }

  @SubscribeMessage('call.answer')
  answer(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    const session = id ? this.sessions.get(id) : undefined;
    if (
      !id ||
      !session ||
      session.calleeSocketId ||
      session.callerId === user.id ||
      !isRecord(payload) ||
      !isCallDescription(payload.description, 'answer')
    ) {
      return { ok: false, error: 'This call is no longer available' };
    }

    clearTimeout(session.timer);
    session.calleeSocketId = client.id;
    this.server.to(session.callerSocketId).emit('call.answered', {
      conversationId: id,
      description: payload.description,
    });
    client
      .to(chatConversationRoom(id))
      .except(session.callerSocketId)
      .emit('call.answered_elsewhere', { conversationId: id });
    return { ok: true };
  }

  @SubscribeMessage('call.ice')
  iceCandidate(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    const session = id ? this.sessions.get(id) : undefined;
    if (
      !id ||
      !session ||
      !isRecord(payload) ||
      !isCallCandidate(payload.candidate)
    ) {
      return { ok: false, error: 'Invalid ICE candidate' };
    }

    const message = { conversationId: id, candidate: payload.candidate };
    if (client.id === session.callerSocketId) {
      if (
        !session.calleeSocketId &&
        session.candidates.length < MAX_CANDIDATES
      ) {
        session.candidates.push(payload.candidate);
      }
      client
        .to(session.calleeSocketId ?? chatConversationRoom(id))
        .emit('call.ice', message);
    } else if (
      user.id !== session.callerId &&
      (!session.calleeSocketId || client.id === session.calleeSocketId)
    ) {
      this.server.to(session.callerSocketId).emit('call.ice', message);
    }
    return { ok: true };
  }

  @SubscribeMessage('call.reject')
  reject(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    const session = id ? this.sessions.get(id) : undefined;
    if (
      id &&
      session &&
      !session.calleeSocketId &&
      session.callerId !== user.id
    ) {
      this.finish(id, 'call.rejected', client);
    }
    return { ok: true };
  }

  @SubscribeMessage('call.end')
  end(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    const session = id ? this.sessions.get(id) : undefined;
    if (!id || !session) return { ok: true };

    const isParticipant =
      client.id === session.callerSocketId ||
      client.id === session.calleeSocketId ||
      (!session.calleeSocketId && user.id !== session.callerId);
    if (isParticipant) this.finish(id, 'call.ended', client);
    return { ok: true };
  }

  handleDisconnect(client: Socket): void {
    for (const [id, session] of this.sessions) {
      if (
        client.id === session.callerSocketId ||
        client.id === session.calleeSocketId
      ) {
        this.finish(id, 'call.ended');
      }
    }
  }

  private conversationOf(client: Socket, payload: unknown): string | null {
    if (!isRecord(payload)) return null;
    const id = payload.conversationId;
    if (typeof id !== 'string' || !isUUID(id)) return null;
    return client.rooms.has(chatConversationRoom(id)) ? id : null;
  }

  private finish(
    id: string,
    event: string,
    sender?: Socket,
    reason?: 'timeout',
  ): void {
    clearTimeout(this.sessions.get(id)?.timer);
    this.sessions.delete(id);
    const room = chatConversationRoom(id);
    (sender ? sender.to(room) : this.server.to(room)).emit(event, {
      conversationId: id,
      reason,
    });
  }
}

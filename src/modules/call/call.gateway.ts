import { Logger, UseFilters } from '@nestjs/common';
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
import { MessageService } from '../message/message.service.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { chatConversationRoom, chatUserRoom } from '../real-time/chat-rooms.js';
import { chatGatewayOptions } from '../real-time/chat-gateway.options.js';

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
  answeredAt?: number;
  memberUserIds: string[];
  invite: Record<string, unknown>;
  candidates: CallCandidate[];
  timer: NodeJS.Timeout;
};

type GroupCallInvite = {
  conversationId: string;
  callType: CallType;
  fromUserId: string;
  fromUser: {
    id: string;
    username: string | null;
    avatarUrl: string | null;
  };
};

type GroupCallSession = {
  invite: GroupCallInvite;
  memberUserIds: string[];
  participants: Map<string, Set<string>>;
  timer: NodeJS.Timeout;
  startedAt: number;
};

type CallActivity = {
  conversationId: string;
  callType: CallType;
  isGroup: boolean;
  status: 'ringing' | 'active' | 'ended';
  fromUserId: string;
  fromUserName: string | null;
};

@UseFilters(WsExceptionFilter)
@Can.Anyone()
@WebSocketGateway(chatGatewayOptions)
export class CallGateway implements OnGatewayDisconnect {
  private readonly logger = new Logger(CallGateway.name);
  @WebSocketServer() private readonly server!: Namespace;
  // Chỉ đúng khi chạy 1 instance; nhiều instance thì chuyển sang Redis
  private readonly sessions = new Map<string, Session>();
  private readonly groupSessions = new Map<string, GroupCallSession>();

  constructor(
    private readonly access: ConversationAccessService,
    private readonly messages: MessageService,
  ) {}

  @SubscribeMessage('group-call.start')
  async startGroupCall(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    if (!id || !isRecord(payload) || !isCallType(payload.callType)) {
      return { ok: false, error: 'Invalid group call request' };
    }

    const membership = await this.access.getMembership(user.id, id);
    if (!membership || membership.type !== TypeConversation.GROUP) {
      return {
        ok: false,
        error: 'Group calls are only available in group chats',
      };
    }
    if (!client.connected) return { ok: false, error: 'Disconnected' };
    const invite: GroupCallInvite = {
      conversationId: id,
      callType: payload.callType,
      fromUserId: user.id,
      fromUser: {
        id: user.id,
        username: user.username,
        avatarUrl: user.avatarUrl,
      },
    };
    const memberUserIds = await this.access.listMemberUserIds(id);
    if (this.groupSessions.has(id)) {
      return { ok: false, error: 'A group call is already in progress' };
    }
    const session: GroupCallSession = {
      invite,
      memberUserIds,
      participants: new Map(),
      timer: setTimeout(() => this.finishGroupCall(id), RING_TIMEOUT_MS),
      startedAt: Date.now(),
    };
    this.groupSessions.set(id, session);
    this.server
      .to(
        session.memberUserIds
          .filter((memberId) => memberId !== user.id)
          .map(chatUserRoom),
      )
      .emit('group-call.started', invite);
    this.emitCallActivity(
      {
        conversationId: id,
        callType: invite.callType,
        isGroup: true,
        status: 'ringing',
        fromUserId: user.id,
        fromUserName: user.username,
      },
      memberUserIds,
    );
    return { ok: true };
  }

  @SubscribeMessage('group-call.sync')
  async syncGroupCalls(@CurrentUser() user: UserEntity): Promise<{
    ok: true;
    calls: GroupCallInvite[];
    activeCalls: CallActivity[];
  }> {
    const calls: GroupCallInvite[] = [];
    const activeCalls: CallActivity[] = [];
    for (const session of this.groupSessions.values()) {
      const membership = await this.access.getMembership(
        user.id,
        session.invite.conversationId,
      );
      if (membership?.type === TypeConversation.GROUP) {
        activeCalls.push({
          conversationId: session.invite.conversationId,
          callType: session.invite.callType,
          isGroup: true,
          status: session.participants.size > 0 ? 'active' : 'ringing',
          fromUserId: session.invite.fromUserId,
          fromUserName: session.invite.fromUser.username,
        });
        if (!session.participants.has(user.id)) calls.push(session.invite);
      }
    }
    return { ok: true, calls, activeCalls };
  }

  @SubscribeMessage('group-call.join')
  async joinGroupCall(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    const session = id ? this.groupSessions.get(id) : undefined;
    if (!id || !session || !isRecord(payload)) {
      return { ok: false, error: 'This group call is no longer available' };
    }
    const membership = await this.access.getMembership(user.id, id);
    if (!membership || membership.type !== TypeConversation.GROUP) {
      return { ok: false, error: 'Forbidden' };
    }

    const sockets = session.participants.get(user.id) ?? new Set<string>();
    sockets.add(client.id);
    session.participants.set(user.id, sockets);
    clearTimeout(session.timer);
    this.emitCallActivity(
      {
        conversationId: id,
        callType: session.invite.callType,
        isGroup: true,
        status: 'active',
        fromUserId: session.invite.fromUserId,
        fromUserName: session.invite.fromUser.username,
      },
      session.memberUserIds,
    );
    client.to(chatConversationRoom(id)).emit('group-call.participant-joined', {
      conversationId: id,
      userId: user.id,
      username: user.username,
      avatarUrl: user.avatarUrl,
    });
    return { ok: true };
  }

  @SubscribeMessage('group-call.leave')
  leaveGroupCall(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: UserEntity,
    @MessageBody() payload: unknown,
  ) {
    const id = this.conversationOf(client, payload);
    if (id) this.removeGroupParticipant(id, user.id, client.id);
    return { ok: true };
  }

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
    const memberUserIds = await this.access.listMemberUserIds(id);
    if (this.sessions.has(id)) {
      return { ok: false, error: 'A call is already in progress' };
    }
    this.sessions.set(id, {
      callerId: user.id,
      callerSocketId: client.id,
      memberUserIds,
      invite,
      candidates: [],
      timer: setTimeout(
        () => this.finish(id, 'call.ended', undefined, 'timeout'),
        RING_TIMEOUT_MS,
      ),
    });
    this.emitCallActivity(
      {
        conversationId: id,
        callType: invite.callType as CallType,
        isGroup: false,
        status: 'ringing',
        fromUserId: user.id,
        fromUserName: user.username,
      },
      memberUserIds,
    );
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
    const activeCalls = [...this.sessions]
      .filter(([id]) => client.rooms.has(chatConversationRoom(id)))
      .map(([id, session]) => ({
        conversationId: id,
        callType: (session.invite.callType as CallType | undefined) ?? 'video',
        isGroup: false,
        status: session.calleeSocketId
          ? ('active' as const)
          : ('ringing' as const),
        fromUserId: session.callerId,
        fromUserName:
          (session.invite.fromUser as { username?: string | null } | undefined)
            ?.username ?? null,
      }));
    return { ok: true, calls, activeCalls };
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
    session.answeredAt = Date.now();
    this.emitCallActivity(
      {
        conversationId: id,
        callType: (session.invite.callType as CallType | undefined) ?? 'video',
        isGroup: false,
        status: 'active',
        fromUserId: session.callerId,
        fromUserName:
          (session.invite.fromUser as { username?: string | null } | undefined)
            ?.username ?? null,
      },
      session.memberUserIds,
    );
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
    for (const [id, session] of this.groupSessions) {
      for (const [userId, sockets] of session.participants) {
        if (sockets.has(client.id)) {
          this.removeGroupParticipant(id, userId, client.id);
          break;
        }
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
    const session = this.sessions.get(id);
    clearTimeout(session?.timer);
    this.sessions.delete(id);
    const room = chatConversationRoom(id);
    (sender ? sender.to(room) : this.server.to(room)).emit(event, {
      conversationId: id,
      reason,
    });
    if (!session) return;

    this.emitCallActivity(
      {
        conversationId: id,
        callType: (session.invite.callType as CallType | undefined) ?? 'video',
        isGroup: false,
        status: 'ended',
        fromUserId: session.callerId,
        fromUserName:
          (session.invite.fromUser as { username?: string | null } | undefined)
            ?.username ?? null,
      },
      session.memberUserIds,
    );
    const status =
      event === 'call.rejected'
        ? 'declined'
        : reason === 'timeout'
          ? 'no-answer'
          : 'ended';
    void this.persistCallMessage(id, session.callerId, {
      callType: (session.invite.callType as CallType | undefined) ?? 'video',
      status,
      durationSeconds: session.answeredAt
        ? Math.round((Date.now() - session.answeredAt) / 1000)
        : null,
      isGroup: false,
      participantCount: session.calleeSocketId ? 2 : 1,
    });
  }

  private removeGroupParticipant(
    conversationId: string,
    userId: string,
    socketId: string,
  ): void {
    const session = this.groupSessions.get(conversationId);
    const sockets = session?.participants.get(userId);
    if (!session || !sockets?.delete(socketId)) return;
    if (sockets.size === 0) {
      session.participants.delete(userId);
      this.server
        .to(chatConversationRoom(conversationId))
        .emit('group-call.participant-left', { conversationId, userId });
    }
    if (session.participants.size > 0) return;

    this.finishGroupCall(conversationId);
  }

  private finishGroupCall(conversationId: string): void {
    const session = this.groupSessions.get(conversationId);
    if (!session) return;
    clearTimeout(session.timer);
    this.groupSessions.delete(conversationId);
    this.server
      .to([
        chatConversationRoom(conversationId),
        ...session.memberUserIds.map(chatUserRoom),
      ])
      .emit('group-call.ended', { conversationId });
    this.emitCallActivity(
      {
        conversationId,
        callType: session.invite.callType,
        isGroup: true,
        status: 'ended',
        fromUserId: session.invite.fromUserId,
        fromUserName: session.invite.fromUser.username,
      },
      session.memberUserIds,
    );
    const status = session.participants.size === 0 ? 'no-answer' : 'ended';
    void this.persistCallMessage(conversationId, session.invite.fromUserId, {
      callType: session.invite.callType,
      status,
      durationSeconds:
        session.participants.size > 0
          ? Math.round((Date.now() - session.startedAt) / 1000)
          : null,
      isGroup: true,
      participantCount: session.participants.size,
    });
  }

  private emitCallActivity(activity: CallActivity, userIds: string[]): void {
    this.server.to(userIds.map(chatUserRoom)).emit('call.status', activity);
  }

  private async persistCallMessage(
    conversationId: string,
    senderId: string,
    details: {
      callType: CallType;
      status: 'ended' | 'declined' | 'no-answer';
      durationSeconds: number | null;
      isGroup: boolean;
      participantCount: number;
    },
  ): Promise<void> {
    try {
      await this.messages.createCallEvent(conversationId, senderId, details);
    } catch (error) {
      this.logger.error(
        `Could not persist call message for conversation ${conversationId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}

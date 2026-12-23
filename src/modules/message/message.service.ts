import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuthorizationService } from '@nestjs/authorization';
import { isUUID } from 'class-validator';
import { LessThan, MoreThan, Repository } from 'typeorm';
import { ConversationPolicy } from '../conversation/conversation.policy.js';
import { ConversationMemberEntity } from '../conversation/entities/conversation-member.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { MessageEntity, MessageType } from './entities/message.entity.js';
import { MessagePolicy } from './message.policy.js';
import { SendMessageDto } from './dto/message.dto.js';
import { AppEvents, type MessageEvent } from '../../common/events/app-event.js';

@Injectable()
export class MessageService {
  constructor(
    @InjectRepository(MessageEntity)
    private readonly messages: Repository<MessageEntity>,
    @InjectRepository(ConversationMemberEntity)
    private readonly members: Repository<ConversationMemberEntity>,
    private readonly authz: AuthorizationService,
    private readonly events: EventEmitter2,
  ) {}

  async authorizeImageUpload(user: UserEntity, conversationId: string) {
    await this.authz.authorize(MessagePolicy, 'send', user, conversationId);
  }

  async authorizeImageRead(user: UserEntity, conversationId: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'view',
      user,
      conversationId,
    );
  }

  async create(user: UserEntity, dto: SendMessageDto) {
    if (dto.type === MessageType.CALL) {
      throw new BadRequestException(
        'Call messages can only be created by the call service.',
      );
    }
    await this.authz.authorize(MessagePolicy, 'send', user, dto.conversationId);
    const message = await this.messages.save(
      this.messages.create({
        conversation: { id: dto.conversationId },
        sender: user,
        content: dto.content,
        type: dto.type ?? MessageType.TEXT,
        fileName: dto.fileName ?? null,
      }),
    );
    const payload = this.toEvent(message, dto.conversationId);
    this.events.emit(AppEvents.MessageCreated, payload);
    return payload;
  }

  async createCallEvent(
    conversationId: string,
    senderId: string,
    details: {
      callType: 'audio' | 'video';
      status: 'ended' | 'declined' | 'no-answer';
      durationSeconds: number | null;
      isGroup: boolean;
      participantCount: number;
    },
  ) {
    const message = await this.messages.save(
      this.messages.create({
        conversation: { id: conversationId },
        sender: { id: senderId },
        content: JSON.stringify(details),
        type: MessageType.CALL,
        fileName: null,
      }),
    );
    const payload = this.toEvent(message, conversationId);
    this.events.emit(AppEvents.MessageCreated, payload);
    return payload;
  }

  async history(
    user: UserEntity,
    conversationId: string,
    before?: Date,
    limit = 30,
  ) {
    await this.authz.authorize(
      ConversationPolicy,
      'view',
      user,
      conversationId,
    );
    const take = Math.min(limit, 100);
    const messages = await this.messages.find({
      where: {
        conversation: { id: conversationId },
        ...(before ? { createdAt: LessThan(before) } : {}),
      },
      relations: { sender: true },
      order: { createdAt: 'DESC' },
      take: take + 1,
    });
    const hasMore = messages.length > take;
    const items = hasMore ? messages.slice(0, take) : messages;
    return {
      items: items.map((message) => this.toEvent(message, conversationId)),
      meta: {
        limit: take,
        hasMore,
        nextBefore:
          items.length > 0
            ? items[items.length - 1].createdAt
            : (before ?? null),
      },
    };
  }

  async since(
    user: UserEntity,
    conversationId: string,
    after: Date,
    limit = 100,
  ) {
    await this.authz.authorize(
      ConversationPolicy,
      'view',
      user,
      conversationId,
    );
    const take = Math.min(limit, 200);
    const messages = await this.messages.find({
      where: {
        conversation: { id: conversationId },
        createdAt: MoreThan(after),
      },
      relations: { sender: true },
      order: { createdAt: 'ASC' },
      take: take + 1,
    });
    const hasMore = messages.length > take;
    const items = hasMore ? messages.slice(0, take) : messages;
    return {
      items: items.map((message) => this.toEvent(message, conversationId)),
      meta: {
        limit: take,
        hasMore,
        nextAfter: items.length > 0 ? items[items.length - 1].createdAt : after,
      },
    };
  }

  async edit(user: UserEntity, messageId: string, content: string) {
    const message = await this.find(messageId);
    await this.authz.authorize(MessagePolicy, 'edit', user, message);
    message.content = content;
    message.editedAt = new Date();
    const saved = await this.messages.save(message);
    const payload = this.toEvent(saved, message.conversation.id);
    this.events.emit(AppEvents.MessageUpdated, payload);
    return payload;
  }

  async remove(user: UserEntity, messageId: string) {
    const message = await this.find(messageId);
    await this.authz.authorize(MessagePolicy, 'delete', user, message);
    await this.messages.softRemove(message);
    const removed = { id: message.id, conversationId: message.conversation.id };
    this.events.emit(AppEvents.MessageDeleted, removed);
    return removed;
  }

  async markRead(user: UserEntity, conversationId: string, messageId: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'view',
      user,
      conversationId,
    );
    const belongs =
      isUUID(messageId) &&
      (await this.messages.exists({
        where: { id: messageId, conversation: { id: conversationId } },
      }));
    if (!belongs) throw new NotFoundException();
    await this.members.update(
      { conversation: { id: conversationId }, user: { id: user.id } },
      { lastReadMessageId: messageId },
    );

    const unreadCount = await this.messages
      .createQueryBuilder('m')
      .innerJoin('m.conversation', 'c')
      .innerJoin('c.members', 'cm')
      .innerJoin('cm.user', 'cmUser', 'cmUser.id = :userId', {
        userId: user.id,
      })
      .leftJoin(MessageEntity, 'lastRead', 'lastRead.id = cm.lastReadMessageId')
      .leftJoin('m.sender', 'sender')
      .where('c.id = :conversationId', { conversationId })
      .andWhere('(sender.id IS NULL OR sender.id != :userId)', {
        userId: user.id,
      })
      .andWhere(
        '(cm.lastReadMessageId IS NULL OR m.createdAt > lastRead.createdAt)',
      )
      .getCount();

    return { unreadCount };
  }

  private async find(id: string) {
    const message = isUUID(id)
      ? await this.messages.findOne({
          where: { id },
          relations: { conversation: true, sender: true },
        })
      : null;
    if (!message) throw new NotFoundException();
    return message;
  }

  private toEvent(
    message: MessageEntity,
    conversationId: string,
  ): MessageEvent {
    return {
      id: message.id,
      conversationId,
      senderId: message.sender?.id ?? null,
      content: message.content,
      type: message.type,
      isRead: message.isRead ?? false,
      fileName: message.fileName ?? null,
      createdAt: message.createdAt,
      editedAt: message.editedAt ?? null,
    };
  }
}

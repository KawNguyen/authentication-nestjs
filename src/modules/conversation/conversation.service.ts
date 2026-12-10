import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthorizationService } from '@nestjs/authorization';
import { In, Not, Repository } from 'typeorm';
import { TypeConversation } from '../../common/enums/type-conversation.enum.js';

import { UserEntity } from '../user/entities/user.entity.js';
import { ConversationPolicy } from './conversation.policy.js';
import {
  ConversationMemberEntity,
  ConversationMemberRole as R,
} from './entities/conversation-member.entity.js';
import { ConversationEntity } from './entities/conversation.entity.js';
import { ConversationAccessService } from './conversation-access.service.js';
import {
  AppEvents,
  MembersChangedEvent,
} from '../../common/events/app-event.js';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MessageEntity } from '../message/entities/message.entity.js';
import { ConversationListDto } from './dto/converastion.dto.js';
import { UpdateConversationPreferencesDto } from './dto/conversation.dto.js';

@Injectable()
export class ConversationService {
  constructor(
    @InjectRepository(ConversationEntity)
    private readonly conversations: Repository<ConversationEntity>,
    @InjectRepository(ConversationMemberEntity)
    private readonly members: Repository<ConversationMemberEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(MessageEntity)
    private readonly messages: Repository<MessageEntity>,
    private readonly access: ConversationAccessService,
    private readonly authz: AuthorizationService,
    private readonly events: EventEmitter2,
  ) {}

  async list(user: UserEntity, dto: ConversationListDto) {
    const { page = 1, limit = 20, type } = dto;

    const ids = await this.access.listConversationIds(user.id);
    if (!ids.length) {
      return {
        items: [],
        meta: { total: 0, page, limit, totalPages: 0 },
      };
    }

    const [conversations, total] = await this.conversations.findAndCount({
      where: {
        id: In(ids),
        ...(type ? { type } : {}),
      },
      relations: {
        members: { user: true },
      },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    if (!conversations.length) {
      return {
        items: [],
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      };
    }

    const conversationIds = conversations.map((c) => c.id);

    // 2. Đếm unreadCount trong 1 query
    const rawUnreadCounts = await this.messages
      .createQueryBuilder('m')
      .innerJoin('m.conversation', 'c')
      .innerJoin('c.members', 'cm')
      .innerJoin('cm.user', 'cmUser', 'cmUser.id = :userId', {
        userId: user.id,
      })
      .leftJoin(MessageEntity, 'lastRead', 'lastRead.id = cm.lastReadMessageId')
      .leftJoin('m.sender', 'sender')
      .select('c.id', 'conversationId')
      .addSelect('COUNT(m.id)', 'unreadCount')
      .where('c.id IN (:...conversationIds)', { conversationIds })
      .andWhere('(sender.id IS NULL OR sender.id != :userId)', {
        userId: user.id,
      })
      .andWhere(
        '(cm.lastReadMessageId IS NULL OR m.createdAt > lastRead.createdAt)',
      )
      .groupBy('c.id')
      .getRawMany<{ conversationId: string | number; unreadCount: string }>();

    const unreadMap = new Map(
      rawUnreadCounts.map((row) => [
        String(row.conversationId),
        Number(row.unreadCount),
      ]),
    );

    // 3a. Lấy id tin nhắn cuối của từng conversation (DISTINCT ON, dùng raw)
    const lastIdRows = await this.messages
      .createQueryBuilder('m')
      .select('DISTINCT ON (m."conversationId") m.id', 'id')
      .addSelect('m."conversationId"', 'conversationId')
      .where('m."conversationId" IN (:...conversationIds)', { conversationIds })
      .orderBy('m."conversationId"', 'ASC')
      .addOrderBy('m."createdAt"', 'DESC')
      .addOrderBy('m.id', 'DESC')
      .getRawMany<{ id: string; conversationId: string }>();

    // 3b. Load message đầy đủ kèm sender
    const lastMessageIds = lastIdRows.map((r) => r.id);

    const lastMessageEntities = lastMessageIds.length
      ? await this.messages.find({
          where: { id: In(lastMessageIds) },
          relations: { sender: true },
        })
      : [];

    const messageById = new Map(lastMessageEntities.map((m) => [m.id, m]));

    const lastMessageMap = new Map<string, MessageEntity>();
    for (const row of lastIdRows) {
      const msg = messageById.get(row.id);
      if (msg) {
        lastMessageMap.set(String(row.conversationId), msg);
      }
    }

    // 4. Gộp dữ liệu
    const items = conversations
      .map((conversation) => ({
        ...conversation,
        unreadCount: unreadMap.get(String(conversation.id)) ?? 0,
        lastMessage: lastMessageMap.get(String(conversation.id)) ?? null,
      }))
      .sort((a, b) => {
        const timeA = new Date(
          a.lastMessage?.createdAt ?? a.createdAt,
        ).getTime();
        const timeB = new Date(
          b.lastMessage?.createdAt ?? b.createdAt,
        ).getTime();
        return timeB - timeA;
      });

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async get(user: UserEntity, conversationId: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'view',
      user,
      conversationId,
    );
    return this.conversations.findOneOrFail({
      where: { id: conversationId },
      relations: { members: { user: true } },
    });
  }

  async updatePreferences(
    user: UserEntity,
    conversationId: string,
    preferences: UpdateConversationPreferencesDto,
  ) {
    await this.authz.authorize(
      ConversationPolicy,
      'view',
      user,
      conversationId,
    );
    const membership = await this.members.findOneByOrFail({
      conversation: { id: conversationId },
      user: { id: user.id },
    });
    membership.isMuted = preferences.isMuted;
    membership.isPinned = preferences.isPinned;
    return this.members.save(membership);
  }

  async createDirect(user: UserEntity, otherUserId: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'createDirect',
      user,
      otherUserId,
    );
    const existing = await this.conversations
      .createQueryBuilder('c')
      .innerJoin('c.members', 'm1', 'm1.userId = :a', { a: user.id })
      .innerJoin('c.members', 'm2', 'm2.userId = :b', { b: otherUserId })
      .where('c.type = :t', { t: TypeConversation.DIRECT })
      .getOne();
    if (existing) return existing;
    return this.create(TypeConversation.DIRECT, null, [
      { userId: user.id, role: R.MEMBER },
      { userId: otherUserId, role: R.MEMBER },
    ]);
  }

  async createGroup(user: UserEntity, name: string, memberIds: string[]) {
    await this.authz.authorize(ConversationPolicy, 'create', user);
    const ids = [...new Set(memberIds)].filter((id) => id !== user.id);
    await this.assertUsersExist(ids);
    return this.create(TypeConversation.GROUP, name, [
      { userId: user.id, role: R.OWNER },
      ...ids.map((userId) => ({ userId, role: R.MEMBER })),
    ]);
  }

  async rename(user: UserEntity, conversationId: string, name: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'update',
      user,
      conversationId,
    );
    await this.conversations.update(conversationId, { name });
    return this.conversations.findOneByOrFail({ id: conversationId });
  }

  async authorizeAvatarUpdate(user: UserEntity, conversationId: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'update',
      user,
      conversationId,
    );
  }

  async updateAvatar(
    user: UserEntity,
    conversationId: string,
    avatarUrl: string,
  ) {
    await this.authorizeAvatarUpdate(user, conversationId);
    await this.conversations.update(conversationId, { avatarUrl });
    return this.conversations.findOneOrFail({
      where: { id: conversationId },
      relations: { members: { user: true } },
    });
  }

  async remove(user: UserEntity, conversationId: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'delete',
      user,
      conversationId,
    );
    await this.destroy(conversationId);
  }

  async addMembers(
    user: UserEntity,
    conversationId: string,
    userIds: string[],
  ) {
    await this.authz.authorize(
      ConversationPolicy,
      'manageMembers',
      user,
      conversationId,
    );
    const ids = [...new Set(userIds)];
    await this.assertUsersExist(ids);
    const existing = await this.members.find({
      where: { conversation: { id: conversationId }, user: { id: In(ids) } },
      select: { user: { id: true } },
    });
    const have = new Set(existing.map((m) => m.user.id));
    const added = ids.filter((id) => !have.has(id));
    if (added.length) {
      await this.members.save(
        added.map((userId) =>
          this.members.create({
            conversation: { id: conversationId },
            user: { id: userId },
            role: R.MEMBER,
          }),
        ),
      );
      this.emitMembers(AppEvents.MembersAdded, conversationId, added);
    }
    return { added };
  }

  async removeMember(
    user: UserEntity,
    conversationId: string,
    targetUserId: string,
  ) {
    await this.authz.authorize(
      ConversationPolicy,
      'removeMember',
      user,
      conversationId,
      targetUserId,
    );
    await this.members.delete({
      conversation: { id: conversationId },
      user: { id: targetUserId },
    });
    this.emitMembers(AppEvents.MembersRemoved, conversationId, [targetUserId]);
  }

  async changeRole(
    user: UserEntity,
    conversationId: string,
    targetUserId: string,
    role: R.ADMIN | R.MEMBER,
  ) {
    await this.authz.authorize(
      ConversationPolicy,
      'changeRole',
      user,
      conversationId,
    );
    const target = await this.members.findOneBy({
      conversation: { id: conversationId },
      user: { id: targetUserId },
    });
    if (!target) throw new NotFoundException('Member not found');
    if (target.role === R.OWNER)
      throw new BadRequestException('Cannot change the owner role');
    target.role = role;
    return this.members.save(target);
  }

  async leave(user: UserEntity, conversationId: string) {
    await this.authz.authorize(
      ConversationPolicy,
      'leave',
      user,
      conversationId,
    );
    const me = await this.members.findOneByOrFail({
      conversation: { id: conversationId },
      user: { id: user.id },
    });
    if (me.role === R.OWNER) {
      const successor = await this.members.findOne({
        where: {
          conversation: { id: conversationId },
          user: { id: Not(user.id) },
        },
        order: { role: 'ASC', createdAt: 'ASC' }, // enum order: owner < admin < member
      });
      if (!successor) return this.destroy(conversationId); // last person: delete the group
      successor.role = R.OWNER;
      await this.members.save(successor);
    }
    await this.members.delete({ id: me.id });
    this.emitMembers(AppEvents.MembersRemoved, conversationId, [user.id]);
  }

  // ---------------------------------------------------------------------

  private async create(
    type: TypeConversation,
    name: string | null,
    members: { userId: string; role: R }[],
  ) {
    const conversation = await this.conversations.manager.transaction(
      async (tx) => {
        const c = await tx.save(
          tx.create(ConversationEntity, { type, name: name ?? '' }),
        );
        await tx.save(
          members.map((m) =>
            tx.create(ConversationMemberEntity, {
              conversation: { id: c.id },
              user: { id: m.userId },
              ...m,
            }),
          ),
        );
        return c;
      },
    );
    this.emitMembers(
      AppEvents.MembersAdded,
      conversation.id,
      members.map((m) => m.userId),
    );
    return conversation;
  }

  private async destroy(conversationId: string) {
    const userIds = await this.members
      .find({
        where: { conversation: { id: conversationId } },
        select: { user: { id: true } },
      })
      .then((rows) => rows.map((r) => r.user.id));
    await this.conversations.delete(conversationId); // FK cascade removes members + messages
    this.emitMembers(AppEvents.MembersRemoved, conversationId, userIds);
  }

  private async assertUsersExist(ids: string[]) {
    if (!ids.length) return;
    const count = await this.users.countBy({ id: In(ids) });
    if (count !== ids.length) throw new BadRequestException('Unknown user id');
  }

  private emitMembers(
    event: string,
    conversationId: string,
    userIds: string[],
  ) {
    this.events.emit(event, {
      conversationId,
      userIds,
    } satisfies MembersChangedEvent);
  }
}

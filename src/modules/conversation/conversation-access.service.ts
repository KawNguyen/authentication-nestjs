import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { TypeConversation } from '../../common/enums/type-conversation.enum.js';
import {
  ConversationMemberEntity,
  ConversationMemberRole,
} from './entities/conversation-member.entity.js';

export interface Membership {
  role: ConversationMemberRole;
  type: TypeConversation;
}

@Injectable()
export class ConversationAccessService {
  constructor(
    @InjectRepository(ConversationMemberEntity)
    private readonly members: Repository<ConversationMemberEntity>,
  ) {}

  async getMembership(
    userId: string,
    conversationId: string,
  ): Promise<Membership | null> {
    if (!isUUID(conversationId)) return null;
    const member = await this.members.findOne({
      where: { user: { id: userId }, conversation: { id: conversationId } },
      relations: { conversation: true },
    });
    return member
      ? { role: member.role, type: member.conversation.type }
      : null;
  }

  async listConversationIds(userId: string): Promise<string[]> {
    const rows = await this.members
      .createQueryBuilder('member')
      .innerJoin('member.user', 'user')
      .innerJoin('member.conversation', 'conversation')
      .select('conversation.id', 'conversationId')
      .where('user.id = :userId', { userId })
      .getRawMany<{ conversationId: string }>();

    return rows.map((row) => row.conversationId);
  }

  async listMemberUserIds(conversationId: string): Promise<string[]> {
    const rows = await this.members
      .createQueryBuilder('member')
      .innerJoin('member.user', 'user')
      .select('user.id', 'userId')
      .where('member.conversation.id = :conversationId', { conversationId })
      .getRawMany<{ userId: string }>();

    return rows.map((row) => row.userId);
  }
}

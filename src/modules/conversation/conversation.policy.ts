import { InjectRepository } from '@nestjs/typeorm';
import { Policy } from '@nestjs/authorization';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { TypeConversation } from '../../common/enums/type-conversation.enum.js';
import {
  FriendEntity,
  FriendStatus,
} from '../friend/entities/friend.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { ConversationAccessService } from './conversation-access.service.js';
import { ConversationMemberRole as R } from './entities/conversation-member.entity.js';

const MANAGERS = [R.OWNER, R.ADMIN];

async function hasRole(
  access: ConversationAccessService,
  user: UserEntity | null,
  conversationId: string,
  roles: R[],
  groupOnly: boolean,
) {
  if (!user) return false;
  const m = await access.getMembership(user.id, conversationId);
  if (!m || !roles.includes(m.role)) return false;
  return !groupOnly || m.type === TypeConversation.GROUP;
}

@Policy()
export class ConversationPolicy {
  constructor(
    private readonly access: ConversationAccessService,
    @InjectRepository(FriendEntity)
    private readonly friends: Repository<FriendEntity>,
  ) {}

  create(user: UserEntity | null) {
    return !!user;
  }

  async createDirect(user: UserEntity | null, otherUserId: string) {
    if (!user || !isUUID(otherUserId) || otherUserId === user.id) return false;
    return this.friends.exists({
      where: [
        {
          requester: { id: user.id },
          addressee: { id: otherUserId },
          status: FriendStatus.ACCEPTED,
        },
        {
          requester: { id: otherUserId },
          addressee: { id: user.id },
          status: FriendStatus.ACCEPTED,
        },
      ],
    });
  }

  async view(user: UserEntity | null, conversationId: string) {
    if (!user) return false;
    return !!(await this.access.getMembership(user.id, conversationId));
  }

  update(user: UserEntity | null, conversationId: string) {
    return hasRole(this.access, user, conversationId, MANAGERS, true);
  }

  manageMembers(user: UserEntity | null, conversationId: string) {
    return hasRole(this.access, user, conversationId, MANAGERS, true);
  }

  changeRole(user: UserEntity | null, conversationId: string) {
    return hasRole(this.access, user, conversationId, [R.OWNER], true);
  }

  delete(user: UserEntity | null, conversationId: string) {
    return hasRole(this.access, user, conversationId, [R.OWNER], true);
  }

  leave(user: UserEntity | null, conversationId: string) {
    return hasRole(
      this.access,
      user,
      conversationId,
      [R.OWNER, R.ADMIN, R.MEMBER],
      true,
    );
  }

  async removeMember(
    user: UserEntity | null,
    conversationId: string,
    targetUserId: string,
  ) {
    if (!user || !isUUID(targetUserId) || targetUserId === user.id)
      return false;
    const actor = await this.access.getMembership(user.id, conversationId);
    if (
      !actor ||
      actor.type !== TypeConversation.GROUP ||
      !MANAGERS.includes(actor.role)
    ) {
      return false;
    }
    const target = await this.access.getMembership(
      targetUserId,
      conversationId,
    );
    if (!target || target.role === R.OWNER) return false;
    return actor.role === R.OWNER || target.role === R.MEMBER;
  }
}

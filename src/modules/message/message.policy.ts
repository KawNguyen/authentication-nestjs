import { Policy } from '@nestjs/authorization';
import { TypeConversation } from '../../common/enums/type-conversation.enum.js';
import { ConversationAccessService } from '../conversation/conversation-access.service.js';
import { ConversationMemberRole as R } from '../conversation/entities/conversation-member.entity.js';
import { UserEntity } from '../user/entities/user.entity.js';
import { MessageEntity, MessageType } from './entities/message.entity.js';

@Policy()
export class MessagePolicy {
  constructor(private readonly access: ConversationAccessService) {}

  async send(user: UserEntity | null, conversationId: string) {
    if (!user) return false;
    return !!(await this.access.getMembership(user.id, conversationId));
  }

  async edit(user: UserEntity, message: MessageEntity) {
    if (message.sender.id !== user.id || message.type !== MessageType.TEXT)
      return false;
    return !!(await this.access.getMembership(
      user.id,
      message.conversation.id,
    ));
  }

  async delete(user: UserEntity, message: MessageEntity) {
    const m = await this.access.getMembership(user.id, message.conversation.id);
    if (!m) return false;
    if (message.sender.id === user.id) return true;
    return (
      m.type === TypeConversation.GROUP &&
      (m.role === R.OWNER || m.role === R.ADMIN)
    );
  }
}

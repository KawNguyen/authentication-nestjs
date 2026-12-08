import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TypeConversation } from '../../../common/enums/type-conversation.enum.js';
import { MessageEntity } from '../../message/entities/message.entity.js';
import { ConversationMemberEntity } from './conversation-member.entity.js';

@Entity({ name: 'conversation' })
export class ConversationEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  avatarUrl: string | null;
  
  @Column()
  name!: string;

  @Column({
    type: 'enum',
    enum: TypeConversation,
    default: TypeConversation.DIRECT,
  })
  type!: TypeConversation;

  @OneToMany(() => MessageEntity, (message) => message.conversation)
  messages!: MessageEntity[];

  @OneToMany(() => ConversationMemberEntity, (member) => member.conversation)
  members!: ConversationMemberEntity[];

  @CreateDateColumn()
  createdAt!: Date;
}

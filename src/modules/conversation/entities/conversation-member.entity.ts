import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { UserEntity } from '../../user/entities/user.entity.js';
import { ConversationEntity } from '../../conversation/entities/conversation.entity.js';

export enum ConversationMemberRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MEMBER = 'member',
}

@Entity({ name: 'conversation_member' })
export class ConversationMemberEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => ConversationEntity, (conversation) => conversation.members)
  conversation!: Relation<ConversationEntity>;

  @ManyToOne(() => UserEntity, (user) => user.members)
  user!: Relation<UserEntity>;

  @Column({
    type: 'enum',
    enum: ConversationMemberRole,
    default: ConversationMemberRole.MEMBER,
  })
  role: ConversationMemberRole;

  @Column({ type: 'uuid', nullable: true })
  lastReadMessageId?: string;

  @Column({ default: false })
  isMuted!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  muteUntil?: Date;

  @Column({ default: false })
  isPinned!: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

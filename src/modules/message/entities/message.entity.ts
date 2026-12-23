import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { ConversationEntity } from '../../conversation/entities/conversation.entity.js';
import { UserEntity } from '../../user/entities/user.entity.js';

export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  VIDEO = 'video',
  AUDIO = 'audio',
  FILE = 'file',
  CALL = 'call',
}

@Entity({ name: 'message' })
export class MessageEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('text')
  content!: string;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  type!: MessageType;

  @ManyToOne(() => ConversationEntity, (conversation) => conversation.messages)
  conversation!: Relation<ConversationEntity>;

  @ManyToOne(() => UserEntity, (user) => user.sentMessages)
  sender!: Relation<UserEntity>;

  @Column({ default: false })
  isRead?: boolean;

  @Column({ type: 'varchar', nullable: true })
  fileName?: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn({ nullable: true })
  editedAt?: Date;
}

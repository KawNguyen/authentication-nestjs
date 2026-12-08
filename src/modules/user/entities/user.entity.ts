import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Role } from '../../../common/enums/role.enum.js';
import { MessageEntity } from '../../message/entities/message.entity.js';
import { FriendEntity } from '../../friend/entities/friend.entity.js';
import { ConversationMemberEntity } from '../../conversation/entities/conversation-member.entity.js';

@Entity({ name: 'user' })
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ unique: true })
  email!: string;

  @Column({ name: 'email_verified', default: false })
  emailVerified!: boolean;

  @Column({ name: 'password_hash', type: 'varchar', select: false })
  passwordHash!: string | null;

  @Column({ type: 'varchar', unique: true, nullable: true })
  username!: string | null;

  @Column({ name: 'avatar_url', type: 'varchar', nullable: true })
  avatarUrl!: string | null;

  @Column({ type: 'enum', enum: Role, default: Role.USER })
  role!: Role;

  @OneToMany(() => ConversationMemberEntity, (member) => member.user)
  members!: ConversationMemberEntity[];

  @OneToMany(() => MessageEntity, (message) => message.sender)
  sentMessages!: MessageEntity[];

  @OneToMany(() => FriendEntity, (friend) => friend.requester)
  sentFriendRequests!: FriendEntity[];

  @OneToMany(() => FriendEntity, (friend) => friend.addressee)
  receivedFriendRequests!: FriendEntity[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { UserEntity } from '../../user/entities/user.entity.js';

export enum FriendStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
}

@Entity({ name: 'friend' })
export class FriendEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => UserEntity, (user) => user.sentFriendRequests)
  requester!: Relation<UserEntity>;

  @ManyToOne(() => UserEntity, (user) => user.receivedFriendRequests)
  addressee!: Relation<UserEntity>;

  @Column({ type: 'enum', enum: FriendStatus, default: FriendStatus.PENDING })
  status!: FriendStatus;

  @CreateDateColumn()
  createdAt!: Date;
}

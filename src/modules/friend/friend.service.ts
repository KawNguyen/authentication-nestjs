import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuthorizationService } from '@nestjs/authorization';
import { Repository } from 'typeorm';
import { UserEntity } from '../user/entities/user.entity.js';
import { FriendEntity, FriendStatus } from './entities/friend.entity.js';
import { AppEvents, FriendEvent } from '../../common/events/app-event.js';
import { FriendPolicy } from './friend.policy.js';
import { ListFriendsDto } from './dto/friend.dto.js';
import { pageMeta } from '../../common/utils/page-meta.util.js';

@Injectable()
export class FriendService {
  constructor(
    @InjectRepository(FriendEntity)
    private readonly friends: Repository<FriendEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly authz: AuthorizationService,
    private readonly events: EventEmitter2,
  ) {}

  async list(user: UserEntity, dto: ListFriendsDto) {
    const { status = FriendStatus.ACCEPTED, page = 1, limit = 24 } = dto;

    const search = dto.query?.trim();

    const qb = this.friends
      .createQueryBuilder('friend')
      .leftJoinAndSelect('friend.requester', 'requester')
      .leftJoinAndSelect('friend.addressee', 'addressee')
      .where('(requester.id = :userId OR addressee.id = :userId)', {
        userId: user.id,
      })
      .andWhere('friend.status = :status', { status });

    // Search người còn lại trong relationship
    if (search) {
      qb.andWhere(
        `(
        CASE
          WHEN requester.id = :userId THEN
            (
              addressee.email ILIKE :search
              OR addressee.username ILIKE :search
              OR addressee.displayName ILIKE :search
            )
          ELSE
            (
              requester.email ILIKE :search
              OR requester.username ILIKE :search
              OR requester.displayName ILIKE :search
            )
        END
      )`,
        {
          userId: user.id,
          search: `%${search}%`,
        },
      );
    }

    const [rows, total] = await qb
      .orderBy('friend.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const items = rows.map((friend) => {
      const isRequester = friend.requester.id === user.id;

      const other = isRequester ? friend.addressee : friend.requester;

      return {
        id: friend.id,
        status: friend.status,
        direction:
          friend.status === FriendStatus.PENDING
            ? isRequester
              ? 'outgoing'
              : 'incoming'
            : undefined,
        createdAt: friend.createdAt,
        user: {
          id: other.id,
          email: other.email,
          username: other.username,
        },
      };
    });

    return {
      items,
      meta: pageMeta(total, page, limit),
    };
  }

  async incoming(user: UserEntity, page = 1, limit = 20) {
    const [rows, total] = await this.friends.findAndCount({
      where: { addressee: { id: user.id }, status: FriendStatus.PENDING },
      relations: { requester: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const items = rows.map((f) => ({
      id: f.id,
      createdAt: f.createdAt,
      user: { id: f.requester.id, email: f.requester.email },
    }));
    return {
      items,
      meta: pageMeta(total, page, limit),
    };
  }

  async acceptedFriendIds(userId: string): Promise<string[]> {
    const rows = await this.friends
      .createQueryBuilder('friend')
      .innerJoin('friend.requester', 'requester')
      .innerJoin('friend.addressee', 'addressee')
      .select('requester.id', 'requesterId')
      .addSelect('addressee.id', 'addresseeId')
      .where('friend.status = :status', { status: FriendStatus.ACCEPTED })
      .andWhere('(requester.id = :userId OR addressee.id = :userId)', {
        userId,
      })
      .getRawMany<{ requesterId: string; addresseeId: string }>();

    return rows.map(({ requesterId, addresseeId }) =>
      requesterId === userId ? addresseeId : requesterId,
    );
  }

  async request(user: UserEntity, addresseeId: string) {
    await this.authz.authorize(FriendPolicy, 'request', user, addresseeId);
    const addressee = await this.users.findOneBy({ id: addresseeId });
    if (!addressee)
      throw new NotFoundException('User not found');

    const existing = await this.friends.find({
      where: [
        {
          requester: { id: user.id },
          addressee: { id: addresseeId },
        },
        {
          requester: { id: addresseeId },
          addressee: { id: user.id },
        },
      ],
      relations: { requester: true, addressee: true },
    });
    if (existing.some((friend) => friend.status !== FriendStatus.REJECTED)) {
      throw new ConflictException('A request or friendship already exists');
    }
    const same = existing.find(
      (friend) =>
        friend.requester.id === user.id && friend.addressee.id === addresseeId,
    );
    let saved: FriendEntity;
    if (same) {
      same.status = FriendStatus.PENDING;
      saved = await this.friends.save(same);
    } else {
      saved = await this.friends.save(
        this.friends.create({
          requester: { id: user.id },
          addressee: { id: addresseeId },
          status: FriendStatus.PENDING,
        }),
      );
    }
    this.emit(AppEvents.FriendRequested, {
      friendId: saved.id,
      requesterId: user.id,
      addresseeId,
      status: saved.status,
      createdAt: saved.createdAt,
      requester: this.toEventUser(user),
      addressee: this.toEventUser(addressee),
    });
    return this.toResponse(saved, user.id, addresseeId);
  }

  accept(user: UserEntity, friendId: string) {
    return this.respond(user, friendId, FriendStatus.ACCEPTED);
  }

  reject(user: UserEntity, friendId: string) {
    return this.respond(user, friendId, FriendStatus.REJECTED);
  }

  async cancel(user: UserEntity, friendId: string) {
    const friend = await this.find(friendId);
    await this.authz.authorize(FriendPolicy, 'cancel', user, friend);
    await this.friends.delete(friend.id);
    this.emitDeleted(friend);
  }

  async remove(user: UserEntity, friendId: string) {
    const friend = await this.find(friendId);
    await this.authz.authorize(FriendPolicy, 'remove', user, friend);
    await this.friends.delete(friend.id);
    this.emitDeleted(friend);
  }

  private async respond(
    user: UserEntity,
    friendId: string,
    status: FriendStatus,
  ) {
    const friend = await this.find(friendId);
    await this.authz.authorize(FriendPolicy, 'respond', user, friend);
    friend.status = status;
    const saved = await this.friends.save(friend);
    this.emit(AppEvents.FriendResponded, {
      friendId: saved.id,
      requesterId: friend.requester.id,
      addresseeId: friend.addressee.id,
      status: saved.status,
      createdAt: saved.createdAt,
      requester: this.toEventUser(friend.requester),
      addressee: this.toEventUser(friend.addressee),
    });
    return this.toResponse(saved, friend.requester.id, friend.addressee.id);
  }

  private async find(id: string) {
    const friend = await this.friends.findOne({
      where: { id },
      relations: { requester: true, addressee: true },
    });
    if (!friend) throw new NotFoundException();
    return friend;
  }

  private emit(event: string, payload: FriendEvent) {
    this.events.emit(event, payload);
  }

  private emitDeleted(friend: FriendEntity) {
    this.emit(AppEvents.FriendDeleted, {
      friendId: friend.id,
      requesterId: friend.requester.id,
      addresseeId: friend.addressee.id,
      status: friend.status,
      createdAt: friend.createdAt,
      requester: this.toEventUser(friend.requester),
      addressee: this.toEventUser(friend.addressee),
    });
  }

  private toEventUser(user: UserEntity) {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      avatarUrl: user.avatarUrl,
    };
  }

  private toResponse(
    friend: FriendEntity,
    requesterId: string,
    addresseeId: string,
  ) {
    return {
      id: friend.id,
      status: friend.status,
      createdAt: friend.createdAt,
      requesterId,
      addresseeId,
    };
  }
}

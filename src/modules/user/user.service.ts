import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum.js';
import { UserEntity } from './entities/user.entity.js';
import { normalize } from '../../common/utils/normalize.util.js';
import { UserIdentityEntity } from './entities/user-identity.entity.js';
import { AuthUser } from './types/user.type.js';
import { FindUserDto } from './dto/user.dto.js';
import {
  FriendEntity,
  FriendStatus,
} from '../friend/entities/friend.entity.js';
import { pageMeta } from '../../common/utils/page-meta.util.js';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userEntity: Repository<UserEntity>,
    @InjectRepository(UserIdentityEntity)
    private readonly identities: Repository<UserIdentityEntity>,
    @Optional()
    @InjectRepository(FriendEntity)
    private readonly friends?: Repository<FriendEntity>,
  ) {}

  async findAll(dto: FindUserDto, currentUserId: string) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 24;
    const query = this.userEntity
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.email',
        'user.username',
        'user.emailVerified',
        'user.role',
        'user.createdAt',
        'user.avatarUrl',
      ])
      .where('user.id != :currentUserId', { currentUserId });

    const search = dto.query?.trim();

    if (search) {
      query.andWhere(
        `(
      user.email ILIKE :search
      OR user.username ILIKE :search
    )`,
        { search: `%${search}%` },
      );
    }
    const [users, total] = await query
      .orderBy('user.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    if (!users.length || !this.friends) {
      const items = users.map((user) => ({
        ...user,
        friendshipStatus: 'none',
        friendRequestId: null,
      }));
      return {
        items,
        meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      };
    }

    const userIds = users.map((user) => user.id);
    const relations = await this.friends.find({
      where: [
        {
          requester: { id: currentUserId },
          addressee: { id: In(userIds) },
        },
        {
          requester: { id: In(userIds) },
          addressee: { id: currentUserId },
        },
      ],
      relations: { requester: true, addressee: true },
    });

    const items = users.map((user) => {
      const matchingRelations = relations.filter(
        (friend) =>
          (friend.requester.id === currentUserId &&
            friend.addressee.id === user.id) ||
          (friend.requester.id === user.id &&
            friend.addressee.id === currentUserId),
      );
      const relation =
        matchingRelations.find(
          (friend) => friend.status === FriendStatus.ACCEPTED,
        ) ??
        matchingRelations.find(
          (friend) => friend.status === FriendStatus.PENDING,
        ) ??
        matchingRelations[0];

      if (!relation || relation.status === FriendStatus.REJECTED) {
        return { ...user, friendshipStatus: 'none', friendRequestId: null };
      }
      if (relation.status === FriendStatus.ACCEPTED) {
        return {
          ...user,
          friendshipStatus: FriendStatus.ACCEPTED,
          friendRequestId: relation.id,
        };
      }
      if (relation.requester.id === currentUserId) {
        return {
          ...user,
          friendshipStatus: 'pending_sent',
          friendRequestId: relation.id,
        };
      }
      return {
        ...user,
        friendshipStatus: 'pending_received',
        friendRequestId: relation.id,
      };
    });
    return {
      items,
      meta: pageMeta(total, page, limit),
    };
  }

  async findById(id: string) {
    const user = await this.userEntity.findOne({ where: { id } });
    if (!user) {
      return null;
    }
    return toUser(user);
  }

  async findByEmail(email: string) {
    const user = await this.userEntity.findOne({ where: { email } });
    if (!user) {
      return null;
    }
    return toUser(user);
  }

  async findCredentials(email: string) {
    const user = await this.userEntity.findOne({
      where: { email },
      select: {
        id: true,
        email: true,
        emailVerified: true,
        username: true,
        role: true,
        passwordHash: true,
      },
    });

    if (!user) {
      return null;
    }

    return {
      user: toUser(user),
      passwordHash: user.passwordHash,
    };
  }

  async findByIdentity(provider: string, subject: string) {
    const identity = await this.identities.findOneBy({ provider, subject });
    return identity ? this.findById(identity.userId) : null;
  }

  async linkIdentity(id: string, provider: string, subject: string) {
    await this.identities.upsert({ provider, subject, userId: id }, [
      'provider',
      'subject',
    ]);
    return this.findById(id);
  }

  async create(
    email: string,
    // username: string,
    {
      passwordHash = null,
      emailVerified = false,
    }: {
      passwordHash?: string | null;
      emailVerified?: boolean;
    } = {},
  ) {
    const existingUser = await this.userEntity.findOne({
      where: { email: normalize(email) },
    });
    if (existingUser) {
      throw new Error('User with this email already exists');
    }

    const user = await this.userEntity.save({
      email: normalize(email),
      passwordHash,
      emailVerified: emailVerified,
      username: null,
      role: Role.USER,
    });

    return toUser(user);
  }

  async updatePasswordHash(id: string, newPasswordHash: string) {
    await this.userEntity.update({ id }, { passwordHash: newPasswordHash });
  }

  async updateEmailVerified(id: string, email: string) {
    const result = await this.userEntity.update(
      { id, email: normalize(email) },
      { emailVerified: true },
    );
    return (result.affected ?? 0) > 0;
  }

  async updateEmail(id: string, newEmail: string) {
    const result = await this.userEntity.update(
      { id },
      { email: normalize(newEmail), emailVerified: false },
    );

    if (!result.affected) {
      return null;
    }

    const row = await this.userEntity.findOne({ where: { id } });
    return row ? toUser(row) : null;
  }

  updateUsername(id: string, newUsername: string | null) {
    return this.userEntity.update({ id }, { username: newUsername });
  }

  async updateProfile(
    id: string,
    profile: { username?: string; avatarUrl?: string },
  ) {
    const result = await this.userEntity.update({ id }, profile);
    if (!result.affected) {
      return null;
    }

    const user = await this.userEntity.findOneBy({ id });
    return user ? toUser(user) : null;
  }

  async updateAvatarUrl(id: string, avatarUrl: string) {
    const result = await this.userEntity.update({ id }, { avatarUrl });
    if (!result.affected) {
      return null;
    }

    return this.userEntity.findOne({ where: { id } });
  }
}

const toUser = (user: AuthUser) => ({
  id: user.id,
  email: user.email,
  emailVerified: user.emailVerified,
  username: user.username,
  avatarUrl: user.avatarUrl,
  role: user.role,
});

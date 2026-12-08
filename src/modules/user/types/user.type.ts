import { UserEntity } from '../entities/user.entity.js';

export type AuthUser = Pick<
  UserEntity,
  'id' | 'email' | 'emailVerified' | 'username' | 'avatarUrl' | 'role'
>;

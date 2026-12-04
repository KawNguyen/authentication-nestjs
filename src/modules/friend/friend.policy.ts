import { Policy } from '@nestjs/authorization';
import { isUUID } from 'class-validator';
import { UserEntity } from '../user/entities/user.entity.js';
import { FriendEntity, FriendStatus } from './entities/friend.entity.js';

@Policy()
export class FriendPolicy {
  /** Send a request: signed in, not to yourself. (Duplicates: unique index + service.) */
  request(user: UserEntity | null, addresseeId: string) {
    return !!user && isUUID(addresseeId) && addresseeId !== user.id;
  }

  /** Accept / reject: only the addressee, only while pending. */
  respond(user: UserEntity, friend: FriendEntity) {
    return (
      friend.addressee.id === user.id && friend.status === FriendStatus.PENDING
    );
  }

  /** Cancel a request: only the requester, only while pending. */
  cancel(user: UserEntity, friend: FriendEntity) {
    return (
      friend.requester.id === user.id && friend.status === FriendStatus.PENDING
    );
  }

  /** Unfriend: either side, only when accepted. */
  remove(user: UserEntity, friend: FriendEntity) {
    return (
      friend.status === FriendStatus.ACCEPTED &&
      (friend.requester.id === user.id || friend.addressee.id === user.id)
    );
  }
}

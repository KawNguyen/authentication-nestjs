import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { FriendStatus } from '../entities/friend.entity.js';

export class SendFriendRequestDto {
  @IsUUID() addresseeId!: string;
}

export class ListFriendsDto {
  @IsOptional()
  @IsEnum(FriendStatus)
  status?: FriendStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 24;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  query?: string;
}

import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ConversationMemberRole } from '../entities/conversation-member.entity.js';

export class CreateDirectDto {
  @IsUUID() userId!: string;
}

export class CreateGroupDto {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  memberIds!: string[];
}

export class UpdateConversationDto {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;
}

export class AddMembersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  userIds!: string[];
}

export class ChangeRoleDto {
  // OWNER is not assignable here: ownership only moves when the owner leaves.
  @IsIn([ConversationMemberRole.ADMIN, ConversationMemberRole.MEMBER])
  role!: ConversationMemberRole.ADMIN | ConversationMemberRole.MEMBER;
}

export class UpdateConversationPreferencesDto {
  @IsBoolean()
  isMuted!: boolean;

  @IsBoolean()
  isPinned!: boolean;
}

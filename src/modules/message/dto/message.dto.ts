import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MessageType } from '../entities/message.entity.js';

export class SendMessageDto {
  @IsUUID() conversationId!: string;
  @IsString() @MinLength(1) @MaxLength(5000) content!: string;
  @IsOptional() @IsEnum(MessageType) type?: MessageType;
  @IsOptional() @IsString() @MaxLength(255) fileName?: string;
}

export class EditMessageDto {
  @IsUUID() messageId!: string;
  @IsString() @MinLength(1) @MaxLength(5000) content!: string;
}

export class DeleteMessageDto {
  @IsUUID() messageId!: string;
}

export class CreateMessageDto {
  @IsString() @MinLength(1) @MaxLength(5000) content!: string;
  @IsOptional() @IsEnum(MessageType) type?: MessageType;
  @IsOptional() @IsString() @MaxLength(255) fileName?: string;
}

export class UpdateMessageDto {
  @IsString() @MinLength(1) @MaxLength(5000) content!: string;
}

export class MarkReadBodyDto {
  @IsUUID() messageId!: string;
}

export class ListMessagesQueryDto {
  /** Older than this createdAt (scroll up). */
  @IsOptional() @Type(() => Date) @IsDate() before?: Date;
  /** Newer than this createdAt (catch up after reconnect). Takes precedence over `before`. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  after?: Date;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

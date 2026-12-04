import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsString,
  IsUUID,
} from 'class-validator';
import { TypeConversation } from '../../../common/enums/type-conversation.enum.js';

export class CreateConversationDto {
  @IsString()
  name!: string;

  @IsEnum(TypeConversation)
  type!: TypeConversation;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  memberIds!: string[];
}

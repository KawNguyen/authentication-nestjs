import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { UserEntity } from '../user/entities/user.entity.js';
import { ConversationService } from './conversation.service.js';
import { minutes, Throttle } from '@nestjs/throttler';

import { CurrentUser } from '@nestjs/authentication';
import {
  AddMembersDto,
  ChangeRoleDto,
  CreateDirectDto,
  CreateGroupDto,
  UpdateConversationPreferencesDto,
  UpdateConversationDto,
} from './dto/conversation.dto.js';
import { ConversationListDto } from './dto/converastion.dto.js';

@Controller('conversations')
export class ConversationController {
  constructor(private readonly conversations: ConversationService) {}

  @Get()
  @Throttle({ default: { limit: 300, ttl: minutes(1) } })
  @Can.Anyone()
  list(@CurrentUser() user: UserEntity, @Query() dto: ConversationListDto) {
    return this.conversations.list(user, dto);
  }

  @Get(':conversationId')
  @Can.Anyone()
  get(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.get(user, id);
  }

  @Patch(':conversationId/preferences')
  @Can.Anyone()
  updatePreferences(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConversationPreferencesDto,
  ) {
    return this.conversations.updatePreferences(user, id, dto);
  }

  @Post('direct')
  @Can.Anyone()
  createDirect(@CurrentUser() user: UserEntity, @Body() dto: CreateDirectDto) {
    return this.conversations.createDirect(user, dto.userId);
  }

  @Post('group')
  @Can.Anyone()
  createGroup(@CurrentUser() user: UserEntity, @Body() dto: CreateGroupDto) {
    return this.conversations.createGroup(user, dto.name, dto.memberIds);
  }

  @Patch(':conversationId')
  @Can.Anyone()
  rename(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConversationDto,
  ) {
    return this.conversations.rename(user, id, dto.name);
  }

  @Delete(':conversationId')
  @HttpCode(204)
  @Can.Anyone()
  remove(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.remove(user, id);
  }

  @Post(':conversationId/members')
  @Can.Anyone()
  addMembers(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: AddMembersDto,
  ) {
    return this.conversations.addMembers(user, id, dto.userIds);
  }

  @Delete(':conversationId/members/:userId')
  @HttpCode(204)
  @Can.Anyone()
  removeMember(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
  ) {
    return this.conversations.removeMember(user, id, targetUserId);
  }

  @Patch(':conversationId/members/:userId/role')
  @Can.Anyone()
  changeRole(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) targetUserId: string,
    @Body() dto: ChangeRoleDto,
  ) {
    return this.conversations.changeRole(user, id, targetUserId, dto.role);
  }

  @Post(':conversationId/leave')
  @HttpCode(204)
  @Can.Anyone()
  leave(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.leave(user, id);
  }
}

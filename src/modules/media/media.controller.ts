import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { CurrentUser, Public } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import { minutes, Throttle } from '@nestjs/throttler';
import { UserEntity } from '../user/entities/user.entity.js';
import { UserService } from '../user/user.service.js';
import { UpdateProfileDto } from '../user/dto/update-profile.dto.js';
import { MessageService } from '../message/message.service.js';
import { ConversationService } from '../conversation/conversation.service.js';
import { MessageType } from '../message/entities/message.entity.js';
import {
  ImageStorageService,
  type ImageUploadFile,
} from './image-storage.service.js';
import {
  imageUploadPipe,
  MAX_IMAGE_SIZE_BYTES,
  optionalImageUploadPipe,
} from './image-upload.pipe.js';

@Controller()
export class MediaController {
  constructor(
    private readonly images: ImageStorageService,
    private readonly users: UserService,
    private readonly messages: MessageService,
    private readonly conversations: ConversationService,
  ) {}

  @Patch('user/me/profile')
  @Can.Anyone()
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES } }),
  )
  async updateProfile(
    @CurrentUser() user: UserEntity,
    @Body() dto: UpdateProfileDto,
    @UploadedFile(optionalImageUploadPipe) file?: ImageUploadFile,
  ) {
    if (dto.username === undefined && !file) {
      throw new BadRequestException('Provide a username or profile image');
    }

    const profile: { username?: string; avatarUrl?: string } = {};
    if (dto.username !== undefined) {
      const username = dto.username.trim();
      if (!username) {
        throw new BadRequestException('Username cannot be empty');
      }
      profile.username = username;
    }
    if (file) {
      const image = await this.images.storeAvatar(file);
      profile.avatarUrl = image.url;
    }

    const updatedUser = await this.users.updateProfile(user.id, profile);
    if (!updatedUser) {
      throw new NotFoundException('User not found');
    }
    return updatedUser;
  }

  @Post('user/me/avatar')
  @Can.Anyone()
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES } }),
  )
  async uploadAvatar(
    @CurrentUser() user: UserEntity,
    @UploadedFile(imageUploadPipe) file: ImageUploadFile,
  ) {
    const image = await this.images.storeAvatar(file);
    const updatedUser = await this.users.updateAvatarUrl(user.id, image.url);
    if (!updatedUser) {
      throw new NotFoundException('User not found');
    }
    return updatedUser;
  }

  @Get('media/avatars/:fileName')
  @Public()
  getAvatar(@Param('fileName') fileName: string) {
    return this.images.getAvatar(fileName);
  }

  @Post('conversations/:conversationId/avatar')
  @Can.Anyone()
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES } }),
  )
  async uploadConversationAvatar(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @UploadedFile(imageUploadPipe) file: ImageUploadFile,
  ) {
    await this.conversations.authorizeAvatarUpdate(user, conversationId);
    const image = await this.images.storeConversationImage(
      conversationId,
      file,
    );
    return this.conversations.updateAvatar(user, conversationId, image.url);
  }

  @Post('conversations/:conversationId/images')
  @Can.Anyone()
  @Throttle({ default: { limit: 10, ttl: minutes(1) } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES } }),
  )
  async uploadConversationImage(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @UploadedFile(imageUploadPipe) file: ImageUploadFile,
  ) {
    await this.messages.authorizeImageUpload(user, conversationId);
    const image = await this.images.storeConversationImage(
      conversationId,
      file,
    );
    return {
      content: image.url,
      type: MessageType.IMAGE,
      fileName: image.fileName,
    };
  }

  @Get('media/conversations/:conversationId/:fileName')
  @Can.Anyone()
  async getConversationImage(
    @CurrentUser() user: UserEntity,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Param('fileName') fileName: string,
  ) {
    await this.messages.authorizeImageRead(user, conversationId);
    return this.images.getConversationImage(conversationId, fileName);
  }
}

import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module.js';
import { MessageModule } from '../message/message.module.js';
import { ConversationModule } from '../conversation/conversation.module.js';
import { ImageStorageService } from './image-storage.service.js';
import { MediaController } from './media.controller.js';

@Module({
  imports: [UserModule, MessageModule, ConversationModule],
  controllers: [MediaController],
  providers: [ImageStorageService],
})
export class MediaModule {}

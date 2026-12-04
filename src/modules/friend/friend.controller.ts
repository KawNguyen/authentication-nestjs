import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { CurrentUser } from '@nestjs/authentication';
import { UserEntity } from '../user/entities/user.entity.js';
import { FriendService } from './friend.service.js';
import { ListFriendsDto, SendFriendRequestDto } from './dto/friend.dto.js';

@Controller('friends')
export class FriendController {
  constructor(private readonly friends: FriendService) {}

  @Get()
  @Can.Anyone()
  list(@CurrentUser() user: UserEntity, @Query() dto: ListFriendsDto) {
    return this.friends.list(user, dto);
  }

  @Get('requests/incoming')
  @Can.Anyone()
  incoming(@CurrentUser() user: UserEntity, @Query() dto: ListFriendsDto) {
    return this.friends.incoming(user, dto.page, dto.limit);
  }

  @Post('requests')
  @Can.Anyone()
  request(@CurrentUser() user: UserEntity, @Body() dto: SendFriendRequestDto) {
    return this.friends.request(user, dto.addresseeId);
  }

  @Post('requests/:id/accept')
  @HttpCode(200)
  @Can.Anyone()
  accept(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.friends.accept(user, id);
  }

  @Post('requests/:id/reject')
  @HttpCode(200)
  @Can.Anyone()
  reject(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.friends.reject(user, id);
  }

  @Delete('requests/:id')
  @HttpCode(204)
  @Can.Anyone()
  cancel(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.friends.cancel(user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @Can.Anyone()
  remove(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.friends.remove(user, id);
  }
}

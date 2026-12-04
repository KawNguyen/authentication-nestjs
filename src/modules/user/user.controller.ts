import {
  Body,
  ConflictException,
  Controller,
  Get,
  Patch,
  Query,
} from '@nestjs/common';
import { UserEntity } from './entities/user.entity.js';
import {
  Authenticate,
  CurrentUser,
  EmailVerificationService,
} from '@nestjs/authentication';
import { EmailDto } from '../auth/dto/reset-password.dto.js';
import { UserService } from './user.service.js';
import { Can } from '@nestjs/authorization';
import { FindUserDto } from './dto/user.dto.js';
import { AuthUser } from './types/user.type.js';

@Controller('user')
export class UserController {
  constructor(
    private readonly userRepo: UserService,
    private readonly emailVerificationService: EmailVerificationService,
  ) {}

  @Get('me')
  @Can.Anyone()
  me(@CurrentUser() user: UserEntity) {
    return user;
  }

  @Get()
  @Can.Anyone()
  findAll(
    @Query() dto: FindUserDto,
    @CurrentUser('id') userId: AuthUser['id'],
  ) {
    return this.userRepo.findAll(dto, userId);
  }

  @Authenticate({ mfa: true })
  @Patch('email')
  @Can.Anyone()
  async changeEmail(@CurrentUser('id') userId: string, @Body() body: EmailDto) {
    if (await this.userRepo.findByEmail(body.email)) {
      throw new ConflictException('Email already in use');
    }

    const user = await this.userRepo.updateEmail(userId, body.email);
    if (user) {
      await this.emailVerificationService.send(user);
    }
    return user;
  }

  @Patch('username')
  @Can.Anyone()
  async changeUsername(
    @CurrentUser('id') userId: string,
    @Body('username') newUsername: string | null,
  ) {
    return this.userRepo.updateUsername(userId, newUsername);
  }
}

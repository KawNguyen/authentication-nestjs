import {
  CurrentUser,
  EmailVerificationService,
  Public,
} from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { UserEntity } from '../user/entities/user.entity.js';
import { Can } from '@nestjs/authorization';

@Controller('auth/email')
export class EmailVerificationController {
  constructor(
    private readonly emailVerificationService: EmailVerificationService,
  ) {}

  @Public()
  @Post('verify')
  @HttpCode(200)
  async verify(@Body('token') token: string) {
    const verified = await this.emailVerificationService.verify(token);
    if (!verified) {
      throw new BadRequestException('Invalid or expired token');
    }
    return { email: verified.email, verified: true };
  }

  @Post('verification')
  @HttpCode(202)
  @Can.Anyone()
  async resend(@CurrentUser() user: UserEntity) {
    if (user.emailVerified) {
      throw new ConflictException('Email already verified');
    }

    await this.emailVerificationService.send(user);
  }
}

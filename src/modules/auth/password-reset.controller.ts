import { PasswordResetService, Public } from '@nestjs/authentication';
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { EmailDto, ResetPasswordDto } from './dto/reset-password.dto.js';
import { minutes, Throttle } from '@nestjs/throttler';
import { accountEmail } from './account-email.js';

@Public()
@Controller('auth/password')
export class PasswordResetController {
  constructor(private readonly passwordResetService: PasswordResetService) {}

  @Throttle({
    default: { limit: 10, ttl: minutes(15) },
    // Per address, from any IP address.
    account: { limit: 3, ttl: minutes(15), getTracker: accountEmail },
  })
  @Post('forgot')
  @HttpCode(202)
  forgot(@Body() body: EmailDto) {
    this.passwordResetService.request(body.email);
  }

  @Post('reset')
  @HttpCode(200)
  async reset(@Body() body: ResetPasswordDto) {
    const result = await this.passwordResetService.reset(
      body.token,
      body.password,
      { signIn: true },
    );
    if (!result) {
      throw new BadRequestException('Invalid or expired link');
    }

    return { mfaRequired: result.signedIn?.session.mfa === 'pending' };
  }
}

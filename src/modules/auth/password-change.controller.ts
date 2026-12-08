import { Body, Controller, HttpCode, Patch } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { AuthService } from './auth.service.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';

@Controller('auth/password')
export class PasswordChangeController {
  constructor(private readonly authService: AuthService) {}

  @Authenticate({ mfa: true })
  @Can.Anyone()
  @Patch('change')
  @HttpCode(200)
  async change(
    @CurrentUser('email') email: string,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.authService.changePassword(
      email,
      dto.currentPassword,
      dto.newPassword,
    );
    return { changed: true };
  }
}

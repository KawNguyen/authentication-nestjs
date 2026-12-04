import {
  Controller,
  Post,
  Body,
  UnauthorizedException,
  HttpCode,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { SignUpDto } from './dto/sign-up.dto.js';
import {
  EmailVerificationService,
  Public,
  SignInService,
} from '@nestjs/authentication';
import { SignInDto } from './dto/sign-in.dto.js';
import { hours, minutes, SkipThrottle, Throttle } from '@nestjs/throttler';

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly emailVerificationService: EmailVerificationService,
  ) {}

  @Throttle({
    default: { limit: 30, ttl: minutes(30) },
    account: { limit: 5, ttl: minutes(30) },
  })
  @Post('sign-up')
  async signUp(@Body() dto: SignUpDto) {
    const user = await this.authService.register(dto);
    await this.signInService.signIn(user.id, { method: 'password' });
    await this.emailVerificationService.send(user);
    return user;
  }

  @SkipThrottle({ account: true })
  @Throttle({ default: { limit: 10, ttl: hours(1) } })
  @Post('sign-in')
  @HttpCode(200)
  async signIn(@Body() dto: SignInDto) {
    const data = await this.authService.verify(dto);
    if (!data) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const { session } = await this.signInService.signIn(data.user.id, {
      method: 'password',
    });
    return {
      id: data.user.id,
      email: data.user.email,
      emailVerified: data.user.emailVerified,
      roles: data.user.role,
      mfaRequired: session.mfa === 'pending',
    };
  }
}

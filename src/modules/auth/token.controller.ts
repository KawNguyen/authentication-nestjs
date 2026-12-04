import {
  Body,
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { TokenRequestDto } from './dto/token-request.dto.js';
import { TokenService } from '@nestjs/authentication';
import { minutes, Throttle } from '@nestjs/throttler';
import { Can } from '@nestjs/authorization';

@Controller('auth/token')
export class TokenController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
  ) {}

  @Can.Anyone()
  @Throttle({
    default: { limit: 30, ttl: minutes(15) },
    account: { limit: 5, ttl: minutes(15) },
  })
  @Post()
  @HttpCode(200)
  async issue(@Body() body: TokenRequestDto) {
    const user = await this.authService.verify({
      email: body.email,
      password: body.password,
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.tokenService.issue(user.user.id, {
      method: 'password',
      claims: { amr: 'pwd' },
      secondFactor: {
        code: body.code,
        recoveryCode: body.recoveryCode,
      },
    });
  }

  @Can.Anyone()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body('refreshToken') refreshToken: string) {
    return this.tokenService.refresh(refreshToken);
  }

  @Can.Anyone()
  @Throttle({
    default: { limit: 30, ttl: minutes(15) },
    account: { limit: 5, ttl: minutes(15) },
  })
  @Post('revoke')
  @HttpCode(204)
  async revoke(@Body('refreshToken') refreshToken: string) {
    await this.tokenService.revoke(refreshToken);
  }
}

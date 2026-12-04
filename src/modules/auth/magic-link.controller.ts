import {
  Body,
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { MagicLinkService, Public } from '@nestjs/authentication';
import { EmailDto } from './dto/reset-password.dto.js';

@Public()
@Controller('auth/magic-link')
export class MagicLinkController {
  constructor(private readonly magicLinkService: MagicLinkService) {}

  @Post()
  @HttpCode(202)
  async request(
    @Body() body: EmailDto,
    @Body('redirectTo') redirectTo?: string,
  ) {
    await this.magicLinkService.create(body.email, { redirectTo });
  }

  @Post('consume')
  @HttpCode(200)
  async consume(@Body('token') token: string) {
    const result = await this.magicLinkService.consume(token);
    if (!result) {
      throw new UnauthorizedException('Invalid or expired link');
    }
    return {
      redirectTo: result.redirectTo ?? '/',
      mfaRequired: result.session.mfa === 'pending',
    };
  }
}

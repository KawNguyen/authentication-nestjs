import {
  Authenticate,
  CurrentSession,
  CurrentUser,
  MfaService,
  Public,
  type SessionRecord,
  SessionService,
  SignInService,
  TokenService,
} from '@nestjs/authentication';
import {
  Body,
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { UserEntity } from '../user/entities/user.entity.js';
import { Can } from '@nestjs/authorization';

@Controller('auth/mfa')
export class MfaController {
  constructor(
    private readonly mfaService: MfaService,
    private readonly signInService: SignInService,
    private readonly sessionService: SessionService,
    private readonly tokenService: TokenService,
  ) {}

  @Can.Anyone()
  @Post('enroll')
  enroll(@CurrentUser() user: UserEntity) {
    return this.mfaService.enroll(user.id, user.email);
  }

  @Can.Anyone()
  @Authenticate({ mfa: true })
  @Post('replace')
  replace(@CurrentUser() user: UserEntity) {
    return this.mfaService.enroll(user.id, user.email, { replace: true });
  }

  @Can.Anyone()
  @Post('confirm')
  @HttpCode(200)
  async confirm(@CurrentUser('id') userId: string, @Body('code') code: string) {
    if (!(await this.signInService.confirmMfa(userId, code))) {
      throw new UnauthorizedException('Invalid code');
    }

    return {
      recoveryCodes: await this.mfaService.generateRecoveryCodes(userId),
    };
  }

  @Public()
  @Post('verify')
  @HttpCode(200)
  async verify(
    @Body('code') code: string | undefined,
    @Body('recoveryCode') recoveryCode: string | undefined,
  ) {
    const issued = await this.signInService.completeMfa({ code, recoveryCode });
    if (!issued) {
      throw new UnauthorizedException('Invalid code');
    }

    return { mfa: issued.session.mfa };
  }

  @Can.Anyone()
  @Authenticate({ mfa: true })
  @Post('disable')
  @HttpCode(204)
  async disable(
    @CurrentUser('id') userId: string,
    @CurrentSession() current: SessionRecord,
    @Body('code') code: string,
  ) {
    if (!(await this.mfaService.verifyTotp(userId, code))) {
      throw new UnauthorizedException('Invalid code');
    }
    await this.mfaService.disable(userId);

    await this.sessionService.revokeAll(userId, { except: current.id });
    await this.tokenService.revokeAll(userId);
  }
}

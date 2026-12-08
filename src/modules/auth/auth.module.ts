import { Module } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { AuthController } from './auth.controller.js';
import { UserModule } from '../user/user.module.js';
import { SessionAuth } from './session-auth.provider.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SessionEntity } from './entities/session.entity.js';
import { EmailVerificationMailer } from './email-verification.mailer.js';
import { EmailVerificationController } from './email-verification.controller.js';
import { PasswordResetMailer } from './password-reset.mailer.js';
import { PasswordResetController } from './password-reset.controller.js';
import { PasswordChangeController } from './password-change.controller.js';
import { TokenController } from './token.controller.js';
import { MfaController } from './mfa.controller.js';
import { OidcController } from './oidc.controller.js';
import { AccountLinker } from './account-linker.js';
import { SessionsController } from './session.controller.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { MagicLinkMailer } from './magic-link.mailer.js';
import { MagicLinkController } from './magic-link.controller.js';
import * as entities from './entities/index.js';
import { TypeOrmAuthenticationStore } from './typeorm-authentication.store.js';

@Module({
  imports: [TypeOrmModule.forFeature(Object.values(entities)), UserModule],
  controllers: [
    AuthController,
    EmailVerificationController,
    PasswordResetController,
    PasswordChangeController,
    TokenController,
    MfaController,
    OidcController,
    MagicLinkController,
    SessionsController,
  ],
  providers: [
    AuthService,
    SessionAuth,
    JwtAuth,
    EmailVerificationMailer,
    PasswordResetMailer,
    AccountLinker,
    MagicLinkMailer,
    TypeOrmAuthenticationStore,
  ],
})
export class AuthModule {}

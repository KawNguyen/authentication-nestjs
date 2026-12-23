import { Module, ValidationPipe } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { UserModule } from './modules/user/user.module.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './config/configuration.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule, google } from '@nestjs/authentication';
import { validate } from './config/env.validation.js';
import { AuthModule } from './modules/auth/auth.module.js';
import {
  FileTemplateEngine,
  LogMailTransport,
  MailModule,
  SmtpTransport,
} from '@nestjs/mail';
import { join } from 'node:path';
import { minutes, normalizeIp, ThrottlerModule } from '@nestjs/throttler';
import { accountEmail } from './modules/auth/account-email.js';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { HttpThrottlerGuard } from './common/guards/http-throttler.guard.js';
import { ConversationModule } from './modules/conversation/conversation.module.js';
import { MessageModule } from './modules/message/message.module.js';
import { FriendModule } from './modules/friend/friend.module.js';
import { AuthorizationModule } from '@nestjs/authorization';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { RealTimeModule } from './modules/real-time/real-time.module.js';
import { CallModule } from './modules/call/call.module.js';
import { ConversationIdToUuid1795700000000 } from './database/migrations/conversation-id-to-uuid.migration.js';
import { AddUserAvatarUrl1796650000000 } from './database/migrations/add-user-avatar-url.migration.js';
import { AddConversationAvatarUrl1796651000000 } from './database/migrations/add-conversation-avatar-url.migration.js';
import { AddCallMessageType1797970000000 } from './database/migrations/add-call-message-type.migration.js';
import { MediaModule } from './modules/media/media.module.js';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'default', ttl: minutes(2), limit: 30 },
      {
        name: 'account',
        ttl: minutes(15),
        limit: 30,
        skipIf: (context) => !accountEmail(context.switchToHttp().getRequest()),
        getTracker: (req) => `${accountEmail(req)}|${normalizeIp(req.ip)}`,
      },
    ]),
    ConfigModule.forRoot({
      isGlobal: true,
      load: configuration,
      validate,
    }),
    MailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        transport: configService.get('mail.smtpUrl')
          ? new SmtpTransport({ url: configService.get('mail.smtpUrl') })
          : new LogMailTransport(),
        templates: new FileTemplateEngine({
          dir: join(import.meta.dirname, 'mail/templates'),
        }),
        from: 'Accounts <accounts@example.com>',
      }),
    }),
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        session: {
          absoluteTtl: '14d',
          idleTtl: '3d',
          trustedOrigins: [
            configService.get('app.frontendUrl') ?? 'http://localhost:3000',
          ],
          metadata: (request) => ({ userAgent: request.headers['user-agent'] }),
        },
        accessToken: {
          key: configService.getOrThrow<string>('jwt.secret'),
          issuer: configService.getOrThrow<string>('app.baseUrl'),
          audience: 'mobile-app',
          ttl: '15m',
        },
        refreshToken: false,
        magicLink: {
          url: `${configService.get('app.frontendUrl')}/magic-link`,
        },
        emailVerification: {
          url: `${configService.get('app.frontendUrl')}/verify-email`,
        },
        passwordReset: {
          url: `${configService.get('app.frontendUrl')}/reset-password`,
        },
        mfa: {
          issuer: 'example.com',
          encryption: {
            keys: [configService.getOrThrow<string>('mfa.encryptionKey')],
          },
        },
        oidc: {
          callbackUrl: `${configService.getOrThrow<string>(
            'app.baseUrl',
          )}/api/v1/auth/oidc/:provider/callback`,
          redirectAfterLogin:
            configService.getOrThrow<string>('app.frontendUrl'),
          providers: {
            google: google({
              clientId: configService.getOrThrow<string>(
                'oidc.google.clientId',
              ),
              clientSecret: configService.getOrThrow<string>(
                'oidc.google.clientSecret',
              ),
            }),
          },
        },
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        url: configService.get<string>('database.url'),
        autoLoadEntities: true,
        migrations: [
          ConversationIdToUuid1795700000000,
          AddUserAvatarUrl1796650000000,
          AddConversationAvatarUrl1796651000000,
          AddCallMessageType1797970000000,
        ],
        migrationsRun: true,
        synchronize: configService.get<string>('nodeEnv') !== 'production',
      }),
    }),
    EventEmitterModule.forRoot(),
    AuthorizationModule.forRoot(),
    UserModule,
    AuthModule,
    ConversationModule,
    MessageModule,
    FriendModule,
    RealTimeModule,
    CallModule,
    MediaModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_PIPE, useValue: new ValidationPipe({ whitelist: true }) },
    { provide: APP_GUARD, useClass: HttpThrottlerGuard },
  ],
})
export class AppModule {}

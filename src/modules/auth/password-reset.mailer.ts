import {
  AuthenticationRegistry,
  PasswordResetHandler,
  PasswordResetLink,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { Mailable, Mailer } from '@nestjs/mail';
import { UserService } from '../user/user.service.js';

@Injectable()
export class PasswordResetMail implements Mailable<PasswordResetLink> {
  render({ url }: PasswordResetLink) {
    return {
      subject: 'Reset your password',
      template: 'reset-password',
      context: {
        url,
      },
    };
  }
}

@Injectable()
export class PasswordResetMailer extends PasswordResetHandler {
  constructor(
    private readonly userRepo: UserService,
    private readonly mailer: Mailer,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string) {
    const found = await this.userRepo.findCredentials(email);
    if (!found) return null;
    return (
      found && {
        id: found.user.id,
        email: found.user.email,
        passwordHash: found.passwordHash,
      }
    );
  }

  async send(link: PasswordResetLink) {
    await this.mailer.send(PasswordResetMail, { to: link.email, data: link });
  }

  updatePassword(userId: string, passwordHash: string) {
    return this.userRepo.updatePasswordHash(userId, passwordHash);
  }
}

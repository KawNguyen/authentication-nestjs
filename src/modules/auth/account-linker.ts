import {
  AuthenticationRegistry,
  OAuthTokens,
  OidcAccountResolver,
  OidcProfile,
  OidcResolveContext,
} from '@nestjs/authentication';
import { ConflictException, Injectable } from '@nestjs/common';
import { UserService } from '../user/user.service.js';

@Injectable()
export class AccountLinker extends OidcAccountResolver {
  constructor(
    private readonly userService: UserService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('oidc', this);
  }

  async resolveUser(
    profile: OidcProfile,
    _tokens: OAuthTokens,
    { linkTo }: OidcResolveContext,
  ) {
    const linked = await this.userService.findByIdentity(
      profile.provider,
      profile.subject,
    );

    if (linkTo) {
      if (linked && linked.id !== linkTo.id) {
        throw new ConflictException(
          'This Google account belongs to another user',
        );
      }
      return this.userService.linkIdentity(
        linkTo.id,
        profile.provider,
        profile.subject,
      );
    }

    if (linked) {
      return linked;
    }

    if (!profile.email || !profile.emailVerified) {
      return null;
    }

    const existing = await this.userService.findByEmail(profile.email);
    if (!existing) {
      const user = await this.userService.create(profile.email, {
        emailVerified: true,
      });

      return this.userService.linkIdentity(
        user.id,
        profile.provider,
        profile.subject,
      );
    }

    if (
      !existing.emailVerified &&
      !(await this.userService.updateEmailVerified(existing.id, profile.email))
    ) {
      throw new ConflictException('This email could not be verified');
    }

    return this.userService.linkIdentity(
      existing.id,
      profile.provider,
      profile.subject,
    );
  }
}

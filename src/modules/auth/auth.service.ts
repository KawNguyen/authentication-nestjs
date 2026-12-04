import { ConflictException, Injectable } from '@nestjs/common';
import { UserService } from '../user/user.service.js';
import { PasswordHasher } from '@nestjs/authentication';
import { SignUpDto } from './dto/sign-up.dto.js';
import { SignInDto } from './dto/sign-in.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UserService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(dto: SignUpDto) {
    if (await this.usersService.findByEmail(dto.email)) {
      throw new ConflictException('Email already registered');
    }

    return this.usersService.create(dto.email, {
      passwordHash: await this.passwordHasher.hash(dto.password),
    });
  }

  async verify(dto: SignInDto) {
    const found = await this.usersService.findCredentials(dto.email);

    const valid = await this.passwordHasher.verify(
      dto.password,
      found?.passwordHash,
    );

    if (!valid || !found?.passwordHash) {
      return null;
    }

    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.usersService.updatePasswordHash(
        found.user.id,
        await this.passwordHasher.hash(dto.password),
      );
    }

    return found;
  }
}

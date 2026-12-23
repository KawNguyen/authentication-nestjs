import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessToken } from 'livekit-server-sdk';
import { UserEntity } from '../user/entities/user.entity.js';

@Injectable()
export class LiveKitCallService {
  constructor(private readonly config: ConfigService) {}

  async createToken(conversationId: string, user: UserEntity) {
    const url = this.config.get<string>('livekit.url');
    const apiKey = this.config.get<string>('livekit.apiKey');
    const apiSecret = this.config.get<string>('livekit.apiSecret');
    if (!url || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Group calls are not configured on the server.',
      );
    }

    const token = new AccessToken(apiKey, apiSecret, {
      identity: user.id,
      name: user.username ?? user.email,
      metadata: JSON.stringify({ avatarUrl: user.avatarUrl }),
      ttl: '2h',
    });
    token.addGrant({
      roomJoin: true,
      room: conversationId,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    return { url, token: await token.toJwt() };
  }
}

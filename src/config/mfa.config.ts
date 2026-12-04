import { registerAs } from '@nestjs/config';
export default registerAs('mfa', () => ({
  encryptionKey: process.env.TOTP_ENCRYPTION_KEY,
}));

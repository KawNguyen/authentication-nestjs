import { registerAs } from '@nestjs/config';

export default registerAs('mail', () => ({
  smtpUrl: process.env.SMTP_URL,
  from: process.env.MAIL_FROM ?? 'Accounts <accounts@example.com>',
  templateDir: process.env.MAIL_TEMPLATE_DIR,
}));

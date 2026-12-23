import appConfig from './app.config.js';
import databaseConfig from './database.config.js';
import jwtConfig from './jwt.config.js';
import mailConfig from './mail.config.js';
import mfaConfig from './mfa.config.js';
import oidcConfig from './oidc.config.js';
import livekitConfig from './livekit.config.js';

export default [
  appConfig,
  mailConfig,
  mfaConfig,
  databaseConfig,
  jwtConfig,
  oidcConfig,
  livekitConfig,
];

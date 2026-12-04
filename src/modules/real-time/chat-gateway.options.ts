import { corsOrigin } from '../../common/utils/cors-origin.util.js';

export const chatGatewayOptions = {
  namespace: 'ws',
  cors: { origin: corsOrigin, credentials: true },
} as const;

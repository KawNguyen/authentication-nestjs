import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerStorage } from '@nestjs/throttler';
import { HttpThrottlerGuard } from './http-throttler.guard.js';

describe('HttpThrottlerGuard', () => {
  it('skips throttling for WebSocket contexts', async () => {
    const guard = new HttpThrottlerGuard([], {} as ThrottlerStorage, new Reflector());
    const context = {
      getType: () => 'ws',
    } as ExecutionContext;

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});

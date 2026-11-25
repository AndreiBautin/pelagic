import { expect, it } from 'vitest';
import { createLogger } from '../src/platform/logger';
it('filters lower-severity events without dropping errors', () => {
  const events: string[] = [];
  const log = createLogger('warn', (entry) => events.push(entry.event));
  log('render.frame', { fps: 60 }, 'info');
  log('config.defaulted');
  log('render.failed', {}, 'error');
  expect(events).toEqual(['config.defaulted', 'render.failed']);
});

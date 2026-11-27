import { expect, test } from 'vitest';
import { portfolioHref } from '../src/ui/portfolio';

test('returns to the matching project locally on either pinned loopback host', () => {
  for (const hostname of ['127.0.0.1', 'localhost']) {
    expect(portfolioHref({ protocol: 'http:', hostname, port: '4392' })).toBe(
      'http://127.0.0.1:4357/#pelagic',
    );
  }
});

test('hosted, other-port and lookalike origins return to the published project scene', () => {
  for (const location of [
    { protocol: 'https:', hostname: 'andreibautin.github.io', port: '' },
    { protocol: 'https:', hostname: 'localhost', port: '4392' },
    { protocol: 'http:', hostname: 'localhost', port: '9999' },
    { protocol: 'http:', hostname: 'localhost.example.test', port: '4392' },
    { protocol: 'http:', hostname: '127.0.0.1.nip.io', port: '4392' },
    { protocol: 'file:', hostname: '', port: '' },
  ])
    expect(portfolioHref(location)).toBe(
      'https://andreibautin.github.io/#pelagic',
    );
});

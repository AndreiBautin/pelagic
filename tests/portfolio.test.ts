import { expect, test } from 'vitest';
import { connectPortfolioReturn, portfolioHref } from '../src/ui/portfolio';

test('ordinary return fades once and page-cache restoration enables the next return', () => {
  const link = new EventTarget() as HTMLAnchorElement;
  Object.assign(link, {
    href: 'http://127.0.0.1:4357/#pelagic',
    target: '',
    hasAttribute: () => false,
  });
  const page = new EventTarget() as Window;
  const timers: (() => void)[] = [];
  const navigations: string[] = [];
  let reduced = false;
  Object.assign(page, {
    matchMedia: () => ({ matches: reduced }),
    setTimeout: (callback: () => void, delay: number) => {
      expect(delay).toBe(240);
      timers.push(callback);
      return timers.length;
    },
    location: { assign: (href: string) => navigations.push(href) },
  });
  const classes = new Set<string>();
  const body = {
    classList: {
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
    },
  } as unknown as HTMLElement;
  connectPortfolioReturn(link, page, body);
  const click = (extra = {}) => {
    const event = new Event('click', { cancelable: true });
    Object.assign(event, { button: 0, ...extra });
    link.dispatchEvent(event);
    return event;
  };
  for (const extra of [
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ])
    expect(click(extra).defaultPrevented).toBe(false);
  reduced = true;
  expect(click().defaultPrevented).toBe(false);
  reduced = false;
  expect(timers).toHaveLength(0);
  expect(click().defaultPrevented).toBe(true);
  click();
  expect(classes.has('leaving')).toBe(true);
  expect(timers).toHaveLength(1);
  timers[0]!();
  expect(navigations).toEqual([link.href]);
  page.dispatchEvent(new Event('pageshow'));
  expect(classes.has('leaving')).toBe(false);
  click();
  expect(timers).toHaveLength(2);
});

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

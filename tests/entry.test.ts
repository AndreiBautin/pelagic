import { expect, test } from 'vitest';
import html from '../index.html?raw';

test('the first document paint uses the portfolio background before modules', () => {
  expect(html.indexOf('background: #030907')).toBeGreaterThan(0);
  expect(html.indexOf('background: #030907')).toBeLessThan(
    html.indexOf('<script'),
  );
  expect(html).toContain('<meta name="theme-color" content="#030907" />');
  // Styles load before paint, rather than waiting on JavaScript to inject them.
  expect(html.indexOf('rel="stylesheet"')).toBeLessThan(
    html.indexOf('</head>'),
  );
});

test('entry offers one ocean and an immediately available portfolio return', () => {
  expect(html).not.toContain('id="ocean-mode"');
  expect(html).toContain('href="https://andreibautin.github.io/#pelagic"');
  expect(html).not.toMatch(/data-add="(?:rock|plant)"/);
  for (const kind of ['fish', 'ray', 'jelly'])
    expect(html).toContain(`data-add="${kind}"`);
});

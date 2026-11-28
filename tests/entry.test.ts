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

test('entry offers the selected open-water animals and an immediately available portfolio return', () => {
  expect(html).toContain('a manta ray and a hammerhead shark');
  expect(html).not.toContain('id="ocean-mode"');
  expect(html).toContain('href="https://andreibautin.github.io/#pelagic"');
  expect(html).not.toContain('data-add=');
  expect(html).not.toContain('id="ocean-add"');
  expect(html).toContain('id="reset"');
});

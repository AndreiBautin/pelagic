import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import html from '../index.html?raw';

interface Node {
  tag: string;
  id: string;
  classes: string[];
  parent: Node | null;
}

interface Rule {
  selector: string;
  body: string;
}

const css = readFileSync('src/style.css', 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

function element(
  tag: string,
  id: string,
  classes: string[],
  parent: Node | null,
): Node {
  return { tag, id, classes, parent };
}

const footer = element('footer', '', ['chrome', 'footer'], null);
const interaction = element('div', '', ['interaction'], footer);
const hint = element('p', 'hint', [], interaction);
const reset = element('button', 'reset', [], footer);
const hide = element('button', 'hide', ['quiet-button'], footer);
const pulse = element('button', 'pulse', ['pulse-button'], interaction);

function matchesCompound(part: string, node: Node): boolean {
  if (part === '*' || /[:[\]]/.test(part)) return false;
  const tag = /^[a-z]+/i.exec(part)?.[0];
  if (tag && tag.toLowerCase() !== node.tag) return false;
  const id = /#([A-Za-z0-9_-]+)/.exec(part)?.[1];
  if (id && id !== node.id) return false;
  const classes = [...part.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(
    (item) => item[1]!,
  );
  return (
    classes.every((name) => node.classes.includes(name)) &&
    Boolean(tag || id || classes.length)
  );
}

function matches(selector: string, node: Node): boolean {
  const parts = selector.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return false;
  let current: Node | null = node;
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]!;
    let found = false;
    while (current) {
      if (matchesCompound(part, current)) {
        found = true;
        current = i === 0 ? current : current.parent;
        break;
      }
      current = current.parent;
    }
    if (!found) return false;
  }
  return true;
}

/** Style rules in source order, including rules nested in @media / @supports. */
function rules(source: string): Rule[] {
  const found: Rule[] = [];
  let i = 0;
  while (i < source.length) {
    while (i < source.length && /\s/.test(source[i]!)) i += 1;
    if (i >= source.length) break;
    if (source[i] === '@') {
      const preludeStart = i;
      while (i < source.length && source[i] !== '{' && source[i] !== ';') {
        i += 1;
      }
      if (source[i] === ';') {
        i += 1;
        continue;
      }
      const prelude = source.slice(preludeStart, i);
      i += 1;
      const innerStart = i;
      let depth = 1;
      while (i < source.length && depth > 0) {
        if (source[i] === '{') depth += 1;
        else if (source[i] === '}') depth -= 1;
        if (depth > 0) i += 1;
      }
      const inner = source.slice(innerStart, i);
      i += 1;
      if (/@(?:media|supports)\b/.test(prelude)) found.push(...rules(inner));
      continue;
    }
    const selectorStart = i;
    while (i < source.length && source[i] !== '{' && source[i] !== '}') {
      i += 1;
    }
    if (source[i] !== '{') break;
    const selector = source.slice(selectorStart, i).trim();
    i += 1;
    const bodyStart = i;
    let depth = 1;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
      if (depth > 0) i += 1;
    }
    const body = source.slice(bodyStart, i);
    i += 1;
    if (selector) found.push({ selector, body });
  }
  return found;
}

const stylesheet = rules(css);

function pointerEvents(node: Node): string {
  let specified: string | null = null;
  for (const rule of stylesheet) {
    const value = /pointer-events\s*:\s*([^;]+)/i.exec(rule.body)?.[1]?.trim();
    if (!value) continue;
    const matched = rule.selector
      .split(',')
      .some((selector) => matches(selector, node));
    if (matched) specified = value;
  }
  if (specified) return specified;
  return node.parent ? pointerEvents(node.parent) : 'auto';
}

it('gives footer controls their own hits and leaves the footer box transparent', () => {
  const footerHtml = html.slice(
    html.indexOf('<footer'),
    html.indexOf('</footer>'),
  );
  expect(footerHtml).toContain('id="reset"');
  expect(footerHtml).toContain('id="hide"');
  expect(footerHtml).toContain('id="pulse"');
  expect(footerHtml).not.toContain('id="swim-link"');
  expect(pointerEvents(footer)).toBe('none');
  expect(pointerEvents(reset)).toBe('auto');
  expect(pointerEvents(hide)).toBe('auto');
  expect(pointerEvents(pulse)).toBe('auto');
  expect(pointerEvents(hint)).not.toBe('none');
});

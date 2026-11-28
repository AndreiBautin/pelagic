import { expect, test } from 'vitest';
import { bindSettings } from '../src/ui/settings';

const setup = () => {
  const classes = new Set<string>();
  const doc = {
    activeElement: null as Element | null,
    body: {
      classList: {
        toggle(name: string, force: boolean) {
          if (force) classes.add(name);
          else classes.delete(name);
        },
      },
    },
  };
  class NodeTarget extends EventTarget {
    hidden = false;
    inert = false;
    children: NodeTarget[] = [];
    attributes = new Map<string, string>();
    focus() {
      doc.activeElement = this as unknown as Element;
    }
    contains(other: unknown): boolean {
      return (
        other === this || this.children.some((child) => child.contains(other))
      );
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, value);
    }
    click() {
      this.dispatchEvent(new Event('click'));
    }
  }
  const settings = new NodeTarget(),
    toggle = new NodeTarget(),
    close = new NodeTarget(),
    first = new NodeTarget(),
    hide = new NodeTarget(),
    show = new NodeTarget(),
    header = new NodeTarget(),
    footer = new NodeTarget(),
    canvas = new NodeTarget();
  settings.hidden = true;
  show.hidden = true;
  settings.children.push(first, close);
  header.children.push(toggle);
  footer.children.push(hide);
  const ui = bindSettings(
    { settings, toggle, close, first, hide, show, chrome: [header, footer] },
    doc,
  );
  return {
    ui,
    doc,
    settings,
    toggle,
    close,
    first,
    hide,
    show,
    header,
    footer,
    canvas,
    classes,
  };
};

test('hiding settings restores reachable focus and makes chrome inert', () => {
  const s = setup();
  s.toggle.click();
  expect(s.doc.activeElement).toBe(s.first);
  expect(s.toggle.attributes.get('aria-expanded')).toBe('true');
  s.ui.setInterfaceHidden(true);
  expect(s.settings.hidden).toBe(true);
  expect(s.doc.activeElement).toBe(s.show);
  expect(s.header.inert && s.footer.inert).toBe(true);
  expect(s.classes.has('ui-hidden')).toBe(true);
  s.show.click();
  expect(s.doc.activeElement).toBe(s.hide);
  expect(s.header.inert || s.footer.inert).toBe(false);
  expect(s.show.hidden).toBe(true);
});

test('closing settings returns held focus but never steals it from the canvas', () => {
  const s = setup();
  s.toggle.click();
  s.close.click();
  expect(s.doc.activeElement).toBe(s.toggle);
  expect(s.toggle.attributes.get('aria-label')).toBe('Open settings');
  s.toggle.click();
  s.canvas.focus();
  expect(s.ui.closeTopmost()).toBe(true);
  expect(s.doc.activeElement).toBe(s.canvas);
  expect(s.ui.closeTopmost()).toBe(false);
  s.ui.setInterfaceHidden(true);
  expect(s.doc.activeElement).toBe(s.canvas);
});

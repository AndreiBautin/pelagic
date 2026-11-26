import { describe, expect, it } from 'vitest';
import { bindShortcuts, isEditable } from '../src/ui/keyboard';
import { bindPanels, type PanelElements } from '../src/ui/panels';

// A minimal DOM seam: plain EventTargets with the hidden/inert/focus/contains
// surface the controls use. It establishes listener and focus bookkeeping
// logic, not native key delivery, button activation or focus rings in a
// browser.
class FakeDocument extends EventTarget {
  activeElement: FakeElement | null = null;
  readonly classes = new Set<string>();
  readonly body = {
    classList: {
      toggle: (name: string, force: boolean): void => {
        if (force) this.classes.add(name);
        else this.classes.delete(name);
      },
    },
  };
}
class FakeElement extends EventTarget {
  hidden = false;
  inert = false;
  isContentEditable = false;
  readonly attributes = new Map<string, string>();
  readonly children: FakeElement[] = [];
  private readonly doc: FakeDocument;
  readonly tagName: string;
  readonly name: string;
  constructor(doc: FakeDocument, tagName = 'DIV', name = tagName) {
    super();
    this.doc = doc;
    this.tagName = tagName;
    this.name = name;
  }
  add(child: FakeElement): FakeElement {
    this.children.push(child);
    return child;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  attr(name: string): string | undefined {
    return this.attributes.get(name);
  }
  focus(): void {
    this.doc.activeElement = this;
  }
  contains(other: unknown): boolean {
    return (
      other === this || this.children.some((child) => child.contains(other))
    );
  }
  click(): void {
    this.dispatchEvent(new Event('click'));
  }
}

interface KeyInit {
  key: string;
  code?: string;
  repeat?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
}

const setup = () => {
  const doc = new FakeDocument();
  const make = (tag: string, name: string, parent?: FakeElement) => {
    const node = new FakeElement(doc, tag, name);
    parent?.add(node);
    return node;
  };
  const masthead = make('HEADER', 'masthead'),
    footer = make('FOOTER', 'footer');
  const canvas = make('CANVAS', 'canvas');
  const mode = make('BUTTON', 'mode', masthead),
    settingsToggle = make('BUTTON', 'settings-toggle', masthead);
  const settings = make('ASIDE', 'settings');
  const settingsClose = make('BUTTON', 'settings-close', settings),
    glow = make('INPUT', 'glow', settings),
    quality = make('SELECT', 'quality', settings),
    swatch = make('BUTTON', 'swatch', settings);
  const oceanAdd = make('BUTTON', 'ocean-add', footer),
    pulseButton = make('BUTTON', 'pulse', footer),
    hide = make('BUTTON', 'hide', footer);
  const oceanPanel = make('ASIDE', 'ocean-panel');
  const oceanClose = make('BUTTON', 'ocean-close', oceanPanel),
    addFish = make('BUTTON', 'add-fish', oceanPanel);
  const show = make('BUTTON', 'show');
  const editable = make('DIV', 'editable');
  editable.isContentEditable = true;
  settings.hidden = true;
  oceanPanel.hidden = true;
  oceanAdd.hidden = true;
  show.hidden = true;
  const elements = {
    settings,
    settingsToggle,
    settingsClose,
    settingsFirst: glow,
    mode,
    oceanAdd,
    oceanPanel,
    oceanClose,
    hide,
    show,
    chrome: [masthead, footer],
  };
  const panels = bindPanels(
    elements as unknown as PanelElements,
    doc as unknown as Parameters<typeof bindPanels>[1],
  );
  const counts = { hide: 0, sound: 0, fullscreen: 0, pulse: 0, fish: 0 };
  const pulse = (): void => {
    counts.pulse++;
  };
  pulseButton.addEventListener('click', pulse);
  addFish.addEventListener('click', () => counts.fish++);
  let aquarium = false;
  // Mirrors connectControls: the mode button toggles the scene, then tells
  // the panels; shortcuts route to the same panel and action functions.
  mode.addEventListener('click', () => {
    aquarium = !aquarium;
    panels.setMode(aquarium);
  });
  const dispose = bindShortcuts(doc, {
    escape: () => panels.closeTopmost(),
    hide: () => {
      counts.hide++;
      panels.setInterfaceHidden(!panels.interfaceHidden);
    },
    sound: () => counts.sound++,
    fullscreen: () => counts.fullscreen++,
    pulse,
  });
  /** Dispatches keydown at the focused element, as a browser would. */
  const key = (
    init: KeyInit,
    target: FakeElement | null = doc.activeElement,
  ) => {
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, {
      key: init.key,
      code: init.code ?? (init.key === ' ' ? 'Space' : `Key${init.key}`),
      repeat: init.repeat ?? false,
      ctrlKey: init.ctrlKey ?? false,
      metaKey: init.metaKey ?? false,
      altKey: init.altKey ?? false,
      isComposing: init.isComposing ?? false,
    });
    Object.defineProperty(event, 'target', { value: target ?? doc });
    doc.dispatchEvent(event);
    return event;
  };
  return {
    doc,
    panels,
    counts,
    key,
    dispose,
    canvas,
    mode,
    settings,
    settingsToggle,
    settingsClose,
    glow,
    quality,
    swatch,
    oceanAdd,
    oceanPanel,
    oceanClose,
    addFish,
    pulseButton,
    hide,
    show,
    editable,
    masthead,
    footer,
  };
};

describe('keyboard shortcuts', () => {
  it('runs H, M and F once per press, ignoring auto-repeat', () => {
    const ui = setup();
    ui.canvas.focus();
    for (const letter of ['h', 'm', 'f']) {
      ui.key({ key: letter });
      for (let i = 0; i < 5; i++) ui.key({ key: letter, repeat: true });
    }
    expect(ui.counts).toMatchObject({ hide: 1, sound: 1, fullscreen: 1 });
    expect(ui.panels.interfaceHidden).toBe(true);
    // The next real press still works.
    ui.key({ key: 'H' });
    expect(ui.counts.hide).toBe(2);
    expect(ui.panels.interfaceHidden).toBe(false);
  });

  it('leaves Ctrl, Meta and Alt chords and IME composition to the browser', () => {
    const ui = setup();
    ui.canvas.focus();
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'isComposing']) {
      for (const letter of ['h', 'm', 'f', 'Escape']) {
        const event = ui.key({ key: letter, [modifier]: true });
        expect(event.defaultPrevented).toBe(false);
      }
      const space = ui.key({ key: ' ', [modifier]: true });
      expect(space.defaultPrevented).toBe(false);
    }
    expect(ui.counts).toMatchObject({
      hide: 0,
      sound: 0,
      fullscreen: 0,
      pulse: 0,
    });
    // Shift is not a chord: Shift+M arrives as 'M' and still toggles.
    ui.key({ key: 'M' });
    expect(ui.counts.sound).toBe(1);
  });

  it('ignores letters and Space typed into any editable target', () => {
    const ui = setup();
    ui.settingsToggle.click();
    const fields = [ui.glow, ui.quality, ui.editable];
    const textarea = new FakeElement(ui.doc, 'textarea');
    for (const field of [...fields, textarea]) {
      field.focus();
      for (const letter of ['h', 'm', 'f']) ui.key({ key: letter });
      expect(ui.key({ key: ' ' }).defaultPrevented).toBe(false);
    }
    expect(ui.counts).toMatchObject({
      hide: 0,
      sound: 0,
      fullscreen: 0,
      pulse: 0,
    });
    expect(isEditable(null)).toBe(false);
    expect(isEditable({ tagName: 'input' })).toBe(true);
    expect(isEditable({ tagName: 'BUTTON' })).toBe(false);
  });

  it('pulses once from Space outside controls and blocks scrolling on repeat', () => {
    const ui = setup();
    ui.canvas.focus();
    expect(ui.key({ key: ' ' }).defaultPrevented).toBe(true);
    expect(ui.key({ key: ' ', repeat: true }).defaultPrevented).toBe(true);
    expect(ui.counts.pulse).toBe(1);
    ui.key({ key: ' ' }, null);
    expect(ui.counts.pulse).toBe(2);
  });

  it('leaves Space on a button to native activation exactly once', () => {
    const ui = setup();
    ui.pulseButton.focus();
    const down = ui.key({ key: ' ' });
    expect(down.defaultPrevented).toBe(false);
    expect(ui.counts.pulse).toBe(0);
    // The browser's own activation fires one click on keyup.
    ui.pulseButton.click();
    expect(ui.counts.pulse).toBe(1);
    ui.swatch.focus();
    ui.key({ key: ' ' });
    expect(ui.counts.pulse).toBe(1);
  });

  it('closes the topmost panel on Escape, even from a form control', () => {
    const ui = setup();
    ui.settingsToggle.click();
    expect(ui.doc.activeElement).toBe(ui.glow);
    ui.key({ key: 'Escape' });
    expect(ui.settings.hidden).toBe(true);
    expect(ui.settingsToggle.attr('aria-expanded')).toBe('false');
    expect(ui.settingsToggle.attr('aria-label')).toBe('Open settings');
    expect(ui.doc.activeElement).toBe(ui.settingsToggle);

    ui.mode.click();
    ui.oceanAdd.click();
    ui.addFish.focus();
    ui.key({ key: 'Escape' });
    expect(ui.oceanPanel.hidden).toBe(true);
    expect(ui.oceanAdd.attr('aria-expanded')).toBe('false');
    expect(ui.doc.activeElement).toBe(ui.oceanAdd);
    // Nothing open: Escape is a no-op and does not move focus.
    ui.canvas.focus();
    ui.key({ key: 'Escape' });
    expect(ui.doc.activeElement).toBe(ui.canvas);
    ui.dispose();
    ui.key({ key: 'h' });
    expect(ui.counts.hide).toBe(0);
  });
});

describe('panel composition and focus', () => {
  it('restores focus from a closed Add to ocean panel and keeps it usable', () => {
    const ui = setup();
    ui.mode.focus();
    ui.mode.click();
    expect(ui.oceanAdd.hidden).toBe(false);
    expect(ui.doc.activeElement).toBe(ui.mode);
    ui.oceanAdd.focus();
    ui.oceanAdd.click();
    expect(ui.oceanPanel.hidden).toBe(false);
    expect(ui.oceanAdd.attr('aria-expanded')).toBe('true');
    ui.oceanClose.focus();
    ui.oceanClose.click();
    expect(ui.oceanPanel.hidden).toBe(true);
    expect(ui.doc.activeElement).toBe(ui.oceanAdd);
    // Reopen and use it normally.
    ui.oceanAdd.click();
    ui.addFish.focus();
    ui.addFish.click();
    expect(ui.counts.fish).toBe(1);
    expect(ui.oceanAdd.attr('aria-expanded')).toBe('true');
  });

  it('moves focus out of the aquarium disclosure only when mode change hides it', () => {
    const ui = setup();
    ui.mode.click();
    ui.oceanAdd.click();
    ui.addFish.focus();
    // A pointer user (e.g. Safari, where click does not focus) leaves the
    // aquarium while focus sits in the panel.
    ui.mode.click();
    expect(ui.oceanAdd.hidden).toBe(true);
    expect(ui.oceanPanel.hidden).toBe(true);
    expect(ui.oceanAdd.attr('aria-expanded')).toBe('false');
    expect(ui.doc.activeElement).toBe(ui.mode);

    ui.mode.click();
    ui.oceanAdd.focus();
    ui.mode.click();
    expect(ui.doc.activeElement).toBe(ui.mode);

    // Focus elsewhere is not stolen by mode changes.
    ui.canvas.focus();
    ui.mode.click();
    ui.mode.click();
    expect(ui.doc.activeElement).toBe(ui.canvas);
    // Add to ocean cannot open while its button is hidden.
    ui.oceanAdd.click();
    ui.panels.setOceanPanel(true);
    expect(ui.oceanPanel.hidden).toBe(true);
    ui.mode.click();
    ui.oceanAdd.click();
    ui.panels.setOceanPanel(false);
    expect(ui.doc.activeElement).toBe(ui.canvas);
  });

  it('keeps settings and Add to ocean mutually exclusive with consistent state', () => {
    const ui = setup();
    ui.mode.click();
    ui.settingsToggle.focus();
    ui.settingsToggle.click();
    expect(ui.settings.hidden).toBe(false);
    expect(ui.settingsToggle.attr('aria-expanded')).toBe('true');
    expect(ui.settingsToggle.attr('aria-label')).toBe('Close settings');
    expect(ui.doc.activeElement).toBe(ui.glow);
    // Opening the ocean panel from inside settings returns focus from the
    // hidden settings to their toggle.
    ui.oceanAdd.click();
    expect(ui.settings.hidden).toBe(true);
    expect(ui.settingsToggle.attr('aria-expanded')).toBe('false');
    expect(ui.settingsToggle.attr('aria-label')).toBe('Open settings');
    expect(ui.oceanPanel.hidden).toBe(false);
    expect(ui.doc.activeElement).toBe(ui.settingsToggle);
    ui.settingsToggle.click();
    expect(ui.oceanPanel.hidden).toBe(true);
    expect(ui.oceanAdd.attr('aria-expanded')).toBe('false');
    expect(ui.settings.hidden).toBe(false);
    ui.settingsClose.click();
    expect(ui.doc.activeElement).toBe(ui.settingsToggle);
    // Closing via the toggle keeps focus on the toggle.
    ui.settingsToggle.click();
    ui.settingsToggle.focus();
    ui.settingsToggle.click();
    expect(ui.settings.hidden).toBe(true);
    expect(ui.doc.activeElement).toBe(ui.settingsToggle);
  });

  it('hides and shows the interface without stranding focus', () => {
    const ui = setup();
    ui.mode.click();
    ui.settingsToggle.click();
    ui.key({ key: 'h' }, ui.swatch);
    expect(ui.panels.interfaceHidden).toBe(true);
    expect(ui.doc.classes.has('ui-hidden')).toBe(true);
    expect(ui.settings.hidden).toBe(true);
    expect(ui.settingsToggle.attr('aria-expanded')).toBe('false');
    expect(ui.settingsToggle.attr('aria-label')).toBe('Open settings');
    expect(ui.masthead.inert && ui.footer.inert).toBe(true);
    expect(ui.show.hidden).toBe(false);
    expect(ui.doc.activeElement).toBe(ui.show);
    ui.show.click();
    expect(ui.panels.interfaceHidden).toBe(false);
    expect(ui.masthead.inert || ui.footer.inert).toBe(false);
    expect(ui.show.hidden).toBe(true);
    expect(ui.doc.activeElement).toBe(ui.hide);

    ui.oceanAdd.click();
    ui.addFish.focus();
    ui.hide.click();
    expect(ui.oceanPanel.hidden).toBe(true);
    expect(ui.oceanAdd.attr('aria-expanded')).toBe('false');
    expect(ui.doc.activeElement).toBe(ui.show);
    ui.key({ key: 'h' });
    expect(ui.doc.activeElement).toBe(ui.hide);

    // From the canvas, H neither steals focus nor strands it.
    ui.canvas.focus();
    ui.key({ key: 'h' });
    ui.key({ key: 'h', repeat: true });
    expect(ui.panels.interfaceHidden).toBe(true);
    expect(ui.doc.activeElement).toBe(ui.canvas);
    ui.key({ key: 'h' });
    expect(ui.panels.interfaceHidden).toBe(false);
    expect(ui.doc.activeElement).toBe(ui.canvas);
    // Subsequent actions work normally.
    ui.settingsToggle.click();
    expect(ui.settings.hidden).toBe(false);
    ui.key({ key: ' ' }, ui.canvas);
    expect(ui.counts.pulse).toBe(1);
  });
});

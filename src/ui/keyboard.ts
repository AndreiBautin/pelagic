/** Structural view of a keydown target; real DOM elements satisfy it. */
interface KeyTarget {
  tagName?: string;
  isContentEditable?: boolean;
}

export interface ShortcutHandlers {
  /** Closes the topmost open panel; returns whether anything closed. */
  escape(): boolean;
  hide(): void;
  sound(): void;
  fullscreen(): void;
  pulse(): void;
}

const EDITABLE = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

/** Text fields, sliders, checkboxes, selects and contenteditable regions. */
export function isEditable(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as KeyTarget;
  return (
    node.isContentEditable === true ||
    EDITABLE.has(String(node.tagName).toUpperCase())
  );
}

const isButton = (target: unknown): boolean =>
  !!target &&
  typeof target === 'object' &&
  String((target as KeyTarget).tagName).toUpperCase() === 'BUTTON';

/**
 * Page keyboard shortcuts. Escape closes the topmost panel even from a form
 * control. H, M and F toggle once per physical press: auto-repeat, IME
 * composition and Ctrl/Meta/Alt chords are left to the browser, as is every
 * key typed into an editable target. Space pulses only outside buttons and
 * editables so native button activation happens exactly once.
 */
export function bindShortcuts(
  target: EventTarget,
  handlers: ShortcutHandlers,
): () => void {
  const listener = (raw: Event): void => {
    const event = raw as KeyboardEvent;
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
      return;
    if (
      event.key === 'Escape' ||
      event.key === 'Esc' ||
      event.code === 'Escape'
    ) {
      if (!event.repeat) handlers.escape();
      return;
    }
    if (isEditable(event.target)) return;
    if (event.code === 'Space') {
      if (isButton(event.target)) return;
      // Keep the page from scrolling even while the key auto-repeats.
      event.preventDefault();
      if (!event.repeat) handlers.pulse();
      return;
    }
    if (event.repeat) return;
    const key = typeof event.key === 'string' ? event.key.toLowerCase() : '';
    if (key === 'h') handlers.hide();
    else if (key === 'm') handlers.sound();
    else if (key === 'f') handlers.fullscreen();
  };
  target.addEventListener('keydown', listener);
  return () => target.removeEventListener('keydown', listener);
}

import type { ChromeNode, PanelDocument, PanelNode } from './panels';

interface SettingsElements {
  settings: PanelNode;
  toggle: PanelNode;
  close: PanelNode;
  first: PanelNode;
  hide: PanelNode;
  show: PanelNode;
  chrome: readonly ChromeNode[];
}

/** One nonmodal settings disclosure; hiding never strands keyboard focus. */
export function bindSettings(el: SettingsElements, doc: PanelDocument) {
  let interfaceHidden = false;
  const focusIn = (...nodes: PanelNode[]) =>
    !!doc.activeElement &&
    nodes.some((node) => node.contains(doc.activeElement));
  const setSettings = (open: boolean, restore = true): void => {
    const stranded = !open && focusIn(el.settings);
    el.settings.hidden = !open;
    el.toggle.setAttribute('aria-expanded', String(open));
    el.toggle.setAttribute(
      'aria-label',
      open ? 'Close settings' : 'Open settings',
    );
    if (open) el.first.focus();
    else if (stranded && restore) el.toggle.focus();
  };
  const result = {
    get interfaceHidden() {
      return interfaceHidden;
    },
    closeTopmost(): boolean {
      if (el.settings.hidden) return false;
      setSettings(false);
      return true;
    },
    setInterfaceHidden(hidden: boolean): void {
      if (hidden === interfaceHidden) return;
      const stranded = hidden
        ? focusIn(...el.chrome, el.settings)
        : focusIn(el.show);
      interfaceHidden = hidden;
      if (hidden) setSettings(false, false);
      doc.body.classList.toggle('ui-hidden', hidden);
      for (const node of el.chrome) node.inert = hidden;
      el.show.hidden = !hidden;
      if (stranded) (hidden ? el.show : el.hide).focus();
    },
  };
  el.toggle.addEventListener('click', () => setSettings(el.settings.hidden));
  el.close.addEventListener('click', () => setSettings(false));
  el.hide.addEventListener('click', () => result.setInterfaceHidden(true));
  el.show.addEventListener('click', () => result.setInterfaceHidden(false));
  return result;
}

/** The slice of an HTMLElement the panel logic needs; tests use fakes. */
export interface PanelNode extends EventTarget {
  hidden: boolean;
  focus(): void;
  contains(other: Node | null): boolean;
  setAttribute(name: string, value: string): void;
}
export interface ChromeNode extends PanelNode {
  inert: boolean;
}
export interface PanelElements {
  settings: PanelNode;
  settingsToggle: PanelNode;
  settingsClose: PanelNode;
  /** First control focused when settings open. */
  settingsFirst: PanelNode;
  mode: PanelNode;
  oceanAdd: PanelNode;
  oceanPanel: PanelNode;
  oceanClose: PanelNode;
  hide: PanelNode;
  show: PanelNode;
  /** Header and footer chrome that become invisible while the UI is hidden. */
  chrome: readonly ChromeNode[];
}
export interface PanelDocument {
  readonly activeElement: Element | null;
  readonly body: { classList: { toggle(name: string, force: boolean): void } };
}
export interface Panels {
  readonly interfaceHidden: boolean;
  setSettings(open: boolean): void;
  setOceanPanel(open: boolean): void;
  /** Reflects aquarium mode in the Add to ocean disclosure. */
  setMode(aquarium: boolean): void;
  setInterfaceHidden(hidden: boolean): void;
  /** Closes the topmost open panel; returns whether anything closed. */
  closeTopmost(): boolean;
}

/**
 * Settings and Add to ocean are nonmodal disclosures: at most one is open,
 * each keeps its button's aria-expanded in step, and focus only moves when it
 * would otherwise be left on something that just became hidden or inert.
 */
export function bindPanels(el: PanelElements, doc: PanelDocument): Panels {
  let interfaceHidden = false;
  const focusIn = (...nodes: PanelNode[]): boolean => {
    const active = doc.activeElement;
    return !!active && nodes.some((node) => node.contains(active));
  };
  const closeSettings = (restore: boolean): void => {
    const hadFocus = focusIn(el.settings);
    el.settings.hidden = true;
    el.settingsToggle.setAttribute('aria-expanded', 'false');
    el.settingsToggle.setAttribute('aria-label', 'Open settings');
    if (restore && hadFocus) el.settingsToggle.focus();
  };
  const closeOcean = (restore: boolean): void => {
    const hadFocus = focusIn(el.oceanPanel);
    el.oceanPanel.hidden = true;
    el.oceanAdd.setAttribute('aria-expanded', 'false');
    if (restore && hadFocus)
      (el.oceanAdd.hidden ? el.mode : el.oceanAdd).focus();
  };
  const panels: Panels = {
    get interfaceHidden() {
      return interfaceHidden;
    },
    setSettings(open) {
      if (!open) return closeSettings(true);
      closeOcean(false);
      el.settings.hidden = false;
      el.settingsToggle.setAttribute('aria-expanded', 'true');
      el.settingsToggle.setAttribute('aria-label', 'Close settings');
      el.settingsFirst.focus();
    },
    setOceanPanel(open) {
      if (!open || el.oceanAdd.hidden) return closeOcean(true);
      closeSettings(true);
      el.oceanPanel.hidden = false;
      el.oceanAdd.setAttribute('aria-expanded', 'true');
    },
    setMode(aquarium) {
      const stranded = focusIn(el.oceanAdd, el.oceanPanel);
      closeOcean(false);
      el.oceanAdd.hidden = !aquarium;
      if (stranded && !aquarium) el.mode.focus();
    },
    setInterfaceHidden(hide) {
      if (hide === interfaceHidden) return;
      const stranded = hide
        ? focusIn(...el.chrome, el.settings, el.oceanPanel)
        : focusIn(el.show);
      interfaceHidden = hide;
      if (hide) {
        closeSettings(false);
        closeOcean(false);
      }
      doc.body.classList.toggle('ui-hidden', hide);
      for (const node of el.chrome) node.inert = hide;
      el.show.hidden = !hide;
      if (stranded) (hide ? el.show : el.hide).focus();
    },
    closeTopmost() {
      if (!el.settings.hidden) closeSettings(true);
      else if (!el.oceanPanel.hidden) closeOcean(true);
      else return false;
      return true;
    },
  };
  el.settingsToggle.addEventListener('click', () =>
    panels.setSettings(el.settings.hidden),
  );
  el.settingsClose.addEventListener('click', () => panels.setSettings(false));
  el.oceanAdd.addEventListener('click', () =>
    panels.setOceanPanel(el.oceanPanel.hidden),
  );
  el.oceanClose.addEventListener('click', () => panels.setOceanPanel(false));
  el.hide.addEventListener('click', () => panels.setInterfaceHidden(true));
  el.show.addEventListener('click', () => panels.setInterfaceHidden(false));
  return panels;
}

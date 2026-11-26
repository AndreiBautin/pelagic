import { Creature } from '../simulation/creature';
import { OceanScene } from '../render/scene';
import { OceanAudio, type AudioState } from '../platform/audio';
import { log } from '../platform/logger';
export function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element ${id}`);
  return found as T;
}
export interface Preferences {
  gentle: boolean;
  quality: 'auto' | 'high' | 'eco';
}
export function connectControls(
  scene: OceanScene,
  creature: Creature,
  audio: OceanAudio,
  preferences: Preferences,
  announce: (message: string) => void,
  resize: () => void,
): void {
  const canvas = scene.canvas,
    settings = element('settings'),
    toggle = element('settings-toggle');
  let downX = 0,
    downY = 0,
    dragging = false,
    pressed = false,
    hidden = false;
  const mode = element<HTMLButtonElement>('ocean-mode'),
    oceanPanel = element('ocean-panel'),
    add = element('ocean-add');
  const showOceanPanel = (open: boolean): void => {
    oceanPanel.hidden = !open;
    add.setAttribute('aria-expanded', String(open));
    if (open) {
      settings.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
  };
  mode.addEventListener('click', () => {
    scene.setEcosystem(!scene.ecosystem);
    const active = scene.ecosystem;
    canvas.setAttribute(
      'aria-label',
      active
        ? 'Interactive aquarium. Click to feed the fish, drag to orbit, or use Add to ocean to add animals and objects.'
        : 'Interactive bioluminescent jellyfish. Move to attract, click to send a light pulse, or drag to orbit.',
    );
    mode.textContent = active ? 'Jellyfish' : 'Ocean';
    mode.setAttribute('aria-pressed', String(active));
    mode.setAttribute(
      'aria-label',
      active ? 'Return to the jellyfish' : 'Explore the ocean ecosystem',
    );
    add.hidden = !active;
    showOceanPanel(false);
    element('pulse-label').textContent = active ? 'Feed' : 'Pulse';
    const hint = element('hint');
    hint.textContent = active
      ? 'Click to feed · Drag to orbit'
      : 'Move to attract · Click to pulse · Drag to orbit';
    hint.classList.remove('faded');
    setTimeout(() => hint.classList.add('faded'), 8000);
  });
  add.addEventListener('click', () => showOceanPanel(oceanPanel.hidden));
  element('ocean-close').addEventListener('click', () => showOceanPanel(false));
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-add]',
  ))
    button.addEventListener('click', () => {
      const kind = button.dataset.add;
      let added = 0;
      if (kind === 'fish' || kind === 'ray' || kind === 'jelly')
        added = scene.ocean.addAnimals(kind);
      if (kind === 'rock' || kind === 'plant')
        added = scene.ocean.addObject(kind) ? 1 : 0;
      if (kind === 'food') added = scene.ocean.feed({ x: 0, y: 2.3, z: 0 });
      if (!added) announce('The ocean is full for this item.');
    });
  element('ocean-reset').addEventListener('click', () => {
    scene.ocean.resetOcean();
    announce('Ocean reset.');
  });
  const setSettings = (open: boolean): void => {
    if (open) showOceanPanel(false);
    settings.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute(
      'aria-label',
      open ? 'Close settings' : 'Open settings',
    );
    if (open) element('glow').focus();
    else toggle.focus();
  };
  toggle.addEventListener('click', () => setSettings(settings.hidden));
  element('settings-close').addEventListener('click', () => setSettings(false));
  const pulse = (): void => {
    if (scene.ecosystem) {
      scene.ocean.feed({ x: 0, y: 2.3, z: 0 });
      return;
    }
    if (
      creature.pulse(creature.attracted ? creature.target : creature.position)
    ) {
      audio.pulse();
    }
  };
  element('pulse').addEventListener('click', pulse);
  canvas.addEventListener('pointerdown', (event) => {
    downX = event.clientX;
    downY = event.clientY;
    dragging = false;
    pressed = true;
    scene.controls.autoRotate = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (scene.ecosystem) return;
    if (pressed && Math.hypot(event.clientX - downX, event.clientY - downY) > 6)
      dragging = true;
    if (dragging) return;
    const point = scene.pointAt(event.clientX, event.clientY);
    creature.attract(point);
    scene.setLight(point, true);
  });
  canvas.addEventListener('pointerup', (event) => {
    if (
      !dragging &&
      Math.hypot(event.clientX - downX, event.clientY - downY) < 7
    ) {
      const point = scene.pointAt(event.clientX, event.clientY);
      if (scene.ecosystem) scene.ocean.feed(point);
      else {
        creature.attract(point);
        pulse();
      }
    }
    pressed = false;
    dragging = false;
  });
  const leave = (): void => {
    pressed = false;
    dragging = false;
    creature.attracted = false;
    scene.setLight(creature.position, false);
  };
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('pointercancel', leave);
  window.addEventListener('blur', leave);
  element<HTMLInputElement>('glow').addEventListener('input', (event) => {
    const value = (event.currentTarget as HTMLInputElement).valueAsNumber;
    scene.uniforms.uGlow.value = value / 100;
    element('glow-value').textContent = `${value}%`;
  });
  element<HTMLInputElement>('current').addEventListener('input', (event) => {
    const value = (event.currentTarget as HTMLInputElement).valueAsNumber;
    creature.current = value * 0.015;
    element('current-value').textContent =
      value < 10
        ? 'Still'
        : value < 45
          ? 'Gentle'
          : value < 75
            ? 'Flowing'
            : 'Strong';
  });
  for (const swatch of document.querySelectorAll<HTMLButtonElement>('.swatch'))
    swatch.addEventListener('click', () => {
      for (const other of document.querySelectorAll('.swatch')) {
        other.classList.toggle('selected', other === swatch);
        other.setAttribute('aria-pressed', String(other === swatch));
      }
      const colors = {
        ice: [0.12, 0.72, 1],
        violet: [0.5, 0.3, 1],
        rose: [1, 0.29, 0.6],
      } as const;
      const name = swatch.dataset.color;
      if (name === 'ice' || name === 'violet' || name === 'rose') {
        const [red, green, blue] = colors[name];
        scene.uniforms.uTint.value.setRGB(red, green, blue);
      }
    });
  element<HTMLSelectElement>('quality').addEventListener('change', (event) => {
    const value = (event.currentTarget as HTMLSelectElement).value;
    if (value === 'auto' || value === 'high' || value === 'eco') {
      preferences.quality = value;
      resize();
    }
  });
  const motion = element<HTMLInputElement>('motion');
  motion.checked = preferences.gentle;
  motion.addEventListener('change', () => {
    preferences.gentle = motion.checked;
    scene.controls.autoRotate = !motion.checked;
  });
  element('capture').addEventListener('click', () => {
    scene.capture();
    announce('Image saved.');
  });
  element('reset').addEventListener('click', () => {
    creature.attracted = false;
    scene.resetCamera();
    scene.controls.autoRotate = !preferences.gentle;
    announce('View reset.');
  });
  const sound = element('sound');
  let soundRequest = 0,
    soundInFlight = 0;
  const showSound = (state: AudioState): void => {
    const on = state === 'on' || state === 'suspended';
    sound.setAttribute('aria-pressed', String(on));
    sound.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
    sound.title =
      state === 'unavailable' ? 'Sound unavailable · M to retry' : 'Sound · M';
  };
  const soundUnavailable = (): void => {
    log('audio.unavailable');
    announce('Sound is unavailable right now. The ocean continues silently.');
  };
  audio.onchange = (state) => {
    showSound(state);
    if (state === 'unavailable' && soundInFlight === 0) soundUnavailable();
  };
  const toggleSound = async (): Promise<void> => {
    const ticket = ++soundRequest;
    soundInFlight++;
    let state: AudioState;
    try {
      state = await audio.toggle();
    } catch {
      state = 'unavailable';
    } finally {
      soundInFlight--;
    }
    if (ticket !== soundRequest) return;
    showSound(state);
    if (state === 'on') announce('Sound on.');
    else if (state === 'off') announce('Sound off.');
    else if (state === 'unavailable') soundUnavailable();
  };
  sound.addEventListener('click', () => {
    void toggleSound();
  });
  const fullscreen = async (): Promise<void> => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      announce('Fullscreen is unavailable here.');
    }
  };
  element('fullscreen').addEventListener('click', () => {
    void fullscreen();
  });
  document.addEventListener('fullscreenchange', () =>
    element('fullscreen').setAttribute(
      'aria-label',
      document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen',
    ),
  );
  const hide = (): void => {
    hidden = !hidden;
    document.body.classList.toggle('ui-hidden', hidden);
    element('show').hidden = !hidden;
    if (hidden) {
      showOceanPanel(false);
      settings.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      element('show').focus();
    } else element('hide').focus();
  };
  element('hide').addEventListener('click', hide);
  element('show').addEventListener('click', hide);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !settings.hidden) {
      setSettings(false);
      return;
    }
    if (event.key === 'Escape' && !oceanPanel.hidden) {
      showOceanPanel(false);
      return;
    }
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement
    )
      return;
    if (event.key.toLowerCase() === 'h') hide();
    if (event.key.toLowerCase() === 'm') void toggleSound();
    if (event.key.toLowerCase() === 'f') void fullscreen();
    if (
      event.code === 'Space' &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      pulse();
    }
  });
}

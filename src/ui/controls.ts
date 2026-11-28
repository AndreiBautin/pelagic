import { Creature } from '../simulation/creature';
import { OceanScene } from '../render/scene';
import { OceanAudio, type AudioState } from '../platform/audio';
import { log } from '../platform/logger';
import { bindCanvasInput } from './input';
import { bindCapture } from './capture';
import { bindShortcuts } from './keyboard';
import { connectPilot } from './pilot';
import { bindSettings } from './settings';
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
): (seconds: number) => void {
  const canvas = scene.canvas;
  const panels = bindSettings(
    {
      settings: element('settings'),
      toggle: element('settings-toggle'),
      close: element('settings-close'),
      first: element('glow'),
      hide: element('hide'),
      show: element('show'),
      chrome: [...document.querySelectorAll<HTMLElement>('.chrome')],
    },
    document,
  );
  const pilot = connectPilot(scene, creature, announce, () => {
    audio.pulse();
  });
  const pulse = (): void => {
    if (pilot.piloting()) {
      pilot.action();
      return;
    }
    if (
      creature.pulse(creature.attracted ? creature.target : creature.position)
    ) {
      audio.pulse();
    }
  };
  element('pulse').addEventListener('click', pulse);
  bindCanvasInput(canvas, window, document, scene, creature, pulse, {
    piloting: pilot.piloting,
    pick: pilot.pick,
    look: pilot.look,
  });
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
    scene.controls.autoRotate = false;
  });
  bindCapture(element('capture'), scene, announce);
  element('reset').addEventListener('click', () => {
    creature.attracted = false;
    pilot.release();
    scene.resetCamera();
    scene.controls.autoRotate = false;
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
  bindShortcuts(document, {
    escape: () => panels.closeTopmost() || pilot.release(),
    hide: () => panels.setInterfaceHidden(!panels.interfaceHidden),
    sound: () => void toggleSound(),
    fullscreen: () => void fullscreen(),
    pulse,
  });
  return pilot.advance;
}

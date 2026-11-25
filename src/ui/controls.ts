import { Creature } from '../simulation/creature';
import { OceanScene } from '../render/scene';
import { OceanAudio } from '../platform/audio';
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
  const setSettings = (open: boolean): void => {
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
    if (
      creature.pulse(creature.attracted ? creature.target : creature.position)
    ) {
      audio.pulse();
      announce('A little light, returned.');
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
      creature.attract(point);
      pulse();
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
    announce('Image saved without the interface.');
  });
  element('reset').addEventListener('click', () => {
    creature.attracted = false;
    scene.resetCamera();
    scene.controls.autoRotate = !preferences.gentle;
    announce('Back to the quiet.');
  });
  const sound = element('sound');
  const toggleSound = async (): Promise<void> => {
    try {
      const enabled = await audio.toggle();
      sound.setAttribute('aria-pressed', String(enabled));
      sound.setAttribute(
        'aria-label',
        enabled ? 'Turn sound off' : 'Turn sound on',
      );
      announce(enabled ? 'Ocean sound on.' : 'Ocean sound off.');
    } catch {
      log('audio.unavailable');
      announce('Sound is unavailable in this browser.');
    }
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
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.suspend();
    else audio.resume();
  });
}

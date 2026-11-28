import { clamp } from '../simulation/math';
import {
  idleInput,
  type SwimInput,
  type SwimSpecies,
} from '../simulation/swim';
import { isEditable } from './keyboard';

const SELECT: Record<string, SwimSpecies> = {
  Digit1: 'jellyfish',
  Digit2: 'manta',
  Digit3: 'hammerhead',
  Numpad1: 'jellyfish',
  Numpad2: 'manta',
  Numpad3: 'hammerhead',
};

const KEY_CODE: Record<string, string> = {
  w: 'KeyW',
  a: 'KeyA',
  s: 'KeyS',
  d: 'KeyD',
  q: 'KeyQ',
  e: 'KeyE',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
};

/** Code when present, otherwise the character a keyboard actually delivered. */
function controlCode(event: KeyboardEvent): string {
  if (event.code && event.code !== 'Unidentified') return event.code;
  const key = typeof event.key === 'string' ? event.key.toLowerCase() : '';
  return KEY_CODE[key] ?? '';
}

/** Held swim keys and mouse look. Releasing the window clears ownership. */
export class SwimControls {
  yaw = 0;
  pitch = 0.12;
  private readonly held = new Set<string>();
  private action = false;
  private select: SwimSpecies | null = null;
  private release = false;
  private owner = 1;

  get generation(): number {
    return this.owner;
  }

  /** Drops held keys so a hidden tab or blur cannot keep swimming. */
  releaseOwnership(): void {
    this.held.clear();
    this.action = false;
    this.select = null;
    this.release = false;
    this.owner++;
  }

  look(dx: number, dy: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.yaw = clamp(this.yaw - dx * 0.0024, -Math.PI, Math.PI);
    this.pitch = clamp(this.pitch - dy * 0.002, -0.7, 0.85);
  }

  aimAt(headingX: number, headingZ: number): void {
    if (!Number.isFinite(headingX) || !Number.isFinite(headingZ)) return;
    this.yaw = Math.atan2(headingX, headingZ);
  }

  choose(species: SwimSpecies): void {
    this.select = species;
    this.release = false;
  }

  requestAction(): void {
    this.action = true;
  }

  requestRelease(): boolean {
    this.release = true;
    this.select = null;
    return true;
  }

  bind(target: EventTarget): () => void {
    const down = (raw: Event): void => {
      const event = raw as KeyboardEvent;
      if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey)
        return;
      if (isEditable(event.target)) return;
      if (event.repeat) return;
      const code = controlCode(event);
      const key = typeof event.key === 'string' ? event.key : '';
      const species =
        SELECT[code] ??
        (key === '1' || key === '2' || key === '3'
          ? SELECT[`Digit${key}`]
          : undefined);
      if (
        species &&
        (!event.code ||
          event.code === 'Unidentified' ||
          event.code in SELECT ||
          event.code.startsWith('Digit') ||
          event.code.startsWith('Numpad'))
      ) {
        this.choose(species);
        return;
      }
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'KeyQ' ||
        code === 'KeyE'
      ) {
        event.preventDefault();
        this.held.add(code);
      }
    };
    const up = (raw: Event): void => {
      const event = raw as KeyboardEvent;
      this.held.delete(controlCode(event));
    };
    target.addEventListener('keydown', down);
    target.addEventListener('keyup', up);
    return () => {
      target.removeEventListener('keydown', down);
      target.removeEventListener('keyup', up);
    };
  }

  /** Snapshot of the keys owned by this generation. */
  read(owner = this.owner): SwimInput {
    if (owner !== this.owner) return idleInput();
    const forward =
      (this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0) -
      (this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0);
    const strafe =
      (this.held.has('KeyD') || this.held.has('ArrowRight') ? 1 : 0) -
      (this.held.has('KeyA') || this.held.has('ArrowLeft') ? 1 : 0);
    const vertical =
      (this.held.has('KeyE') ? 1 : 0) - (this.held.has('KeyQ') ? 1 : 0);
    const input: SwimInput = {
      select: this.select,
      release: this.release,
      yaw: this.yaw,
      pitch: this.pitch,
      forward,
      strafe,
      vertical,
      action: this.action,
    };
    this.select = null;
    this.release = false;
    this.action = false;
    return input;
  }
}

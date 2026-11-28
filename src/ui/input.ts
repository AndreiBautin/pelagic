import type { Creature } from '../simulation/creature';
import type { Vec3 } from '../simulation/math';

/** Movement (CSS px) beyond which a press becomes an orbit drag. */
export const DRAG_THRESHOLD = 6;

export interface PointerSample {
  pointerId: number;
  clientX: number;
  clientY: number;
  button: number;
  buttons: number;
  isPrimary: boolean;
  movementX?: number;
  movementY?: number;
}

interface Contact {
  id: number;
  x: number;
  y: number;
  eligible: boolean;
}

/**
 * Pointer ownership for canvas clicks. Only one primary-button contact that
 * stays alone and still can complete a click. Any second pointer, nonprimary
 * button, drag, leave or cancellation forfeits the gesture until every
 * pointer it saw has been released. Pointers it never saw go down are ignored.
 */
export class PointerGesture {
  private readonly active = new Set<number>();
  private contact: Contact | undefined;

  get pressed(): boolean {
    return this.active.size > 0;
  }

  /** Returns whether the press can still become a single click. */
  down(event: PointerSample): boolean {
    this.active.add(event.pointerId);
    if (this.active.size === 1) {
      this.contact = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        eligible: event.isPrimary && event.button === 0,
      };
    } else if (this.contact) this.contact.eligible = false;
    return !!this.contact?.eligible;
  }

  /** Returns whether this move may guide the attraction light. */
  move(event: PointerSample): boolean {
    if (this.active.size === 0) return true;
    const contact = this.contact;
    if (!contact || contact.id !== event.pointerId || !contact.eligible)
      return false;
    if (
      (event.buttons & ~1) !== 0 ||
      !(
        Math.hypot(event.clientX - contact.x, event.clientY - contact.y) <=
        DRAG_THRESHOLD
      )
    ) {
      contact.eligible = false;
      return false;
    }
    return true;
  }

  /** Returns whether this release completes a genuine single click. */
  up(event: PointerSample): boolean {
    if (!this.active.delete(event.pointerId)) return false;
    const contact = this.contact;
    const click =
      !!contact &&
      contact.id === event.pointerId &&
      contact.eligible &&
      this.active.size === 0 &&
      event.button === 0 &&
      Math.hypot(event.clientX - contact.x, event.clientY - contact.y) <=
        DRAG_THRESHOLD;
    if (this.active.size === 0) this.contact = undefined;
    return click;
  }

  /** A pointer left without releasing over the canvas: it forfeits. */
  leave(pointerId: number): void {
    if (!this.active.delete(pointerId)) return;
    if (this.contact) this.contact.eligible = false;
    if (this.active.size === 0) this.contact = undefined;
  }

  /** Cancellation, blur or a hidden page forfeits the whole gesture. */
  reset(): void {
    this.active.clear();
    this.contact = undefined;
  }
}

/** The slice of OceanScene the canvas input needs. */
export interface InputScene {
  readonly ecosystem?: boolean;
  readonly ocean?: { feed(point: Vec3): number };
  readonly controls: { autoRotate: boolean };
  pointAt(clientX: number, clientY: number): Vec3;
  setLight(point: Vec3, visible: boolean): void;
}

interface VisibilitySource extends EventTarget {
  readonly visibilityState: DocumentVisibilityState;
}

/**
 * Listens beside OrbitControls without capturing, preventing default or
 * focusing, so orbit and zoom keep their own pointer handling.
 */
export interface CanvasHooks {
  /** When true, hover no longer attracts the jellyfish. */
  piloting?: () => boolean;
  /** Return true when the click picked an animal. */
  pick?: (clientX: number, clientY: number) => boolean;
  /** Mouse look in CSS pixels. No pointer lock. */
  look?: (dx: number, dy: number) => void;
}

export function bindCanvasInput(
  canvas: EventTarget,
  win: EventTarget,
  doc: VisibilitySource,
  scene: InputScene,
  creature: Creature,
  pulse: () => void,
  hooks?: CanvasHooks,
): () => void {
  const gesture = new PointerGesture();
  const release = (): void => {
    creature.attracted = false;
    scene.setLight(creature.position, false);
  };
  const forfeit = (): void => {
    gesture.reset();
    release();
  };
  const sample = (event: Event): PointerSample => event as PointerEvent;
  const listeners: [EventTarget, string, (event: Event) => void][] = [
    [
      canvas,
      'pointerdown',
      (event) => {
        if (!gesture.down(sample(event))) release();
        scene.controls.autoRotate = false;
      },
    ],
    [
      canvas,
      'pointermove',
      (event) => {
        const e = sample(event);
        if (hooks?.piloting?.()) {
          const rawX = e.movementX;
          const rawY = e.movementY;
          const dx =
            typeof rawX === 'number' && Number.isFinite(rawX) ? rawX : 0;
          const dy =
            typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : 0;
          if (dx !== 0 || dy !== 0) hooks.look?.(dx, dy);
        }
        // Drags keep the last guide point, as before; only hover and a still
        // single contact move it.
        if (!gesture.move(e) || scene.ecosystem || hooks?.piloting?.()) return;
        const point = scene.pointAt(e.clientX, e.clientY);
        creature.attract(point);
        scene.setLight(point, true);
      },
    ],
    [
      canvas,
      'pointerup',
      (event) => {
        const e = sample(event);
        if (!gesture.up(e)) return;
        if (hooks?.pick?.(e.clientX, e.clientY)) return;
        const point = scene.pointAt(e.clientX, e.clientY);
        if (scene.ecosystem && scene.ocean) scene.ocean.feed(point);
        else {
          creature.attract(point);
          pulse();
        }
      },
    ],
    [
      canvas,
      'pointerleave',
      (event) => {
        gesture.leave(sample(event).pointerId);
        release();
      },
    ],
    [canvas, 'pointercancel', forfeit],
    [win, 'blur', forfeit],
    [
      doc,
      'visibilitychange',
      () => {
        if (doc.visibilityState === 'hidden') forfeit();
      },
    ],
  ];
  for (const [target, type, listener] of listeners)
    target.addEventListener(type, listener);
  return () => {
    for (const [target, type, listener] of listeners)
      target.removeEventListener(type, listener);
  };
}

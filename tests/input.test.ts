import { describe, expect, it } from 'vitest';
import { Creature } from '../src/simulation/creature';
import { OceanLife } from '../src/simulation/ocean';
import { seededRandom, type Vec3 } from '../src/simulation/math';
import { bindCanvasInput, type InputScene } from '../src/ui/input';

// A minimal DOM seam: plain EventTargets receive the same event types the
// browser dispatches. This establishes listener logic, not native touch
// delivery, OrbitControls interplay or pointer capture in a real browser.
class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
}
interface PointerInit {
  id?: number;
  x?: number;
  y?: number;
  button?: number;
  buttons?: number;
  primary?: boolean;
}
const pointer = (type: string, init: PointerInit = {}): Event =>
  Object.assign(new Event(type), {
    pointerId: init.id ?? 1,
    clientX: init.x ?? 100,
    clientY: init.y ?? 100,
    button: init.button ?? (type === 'pointermove' ? -1 : 0),
    buttons: init.buttons ?? (type === 'pointerup' ? 0 : 1),
    isPrimary: init.primary ?? true,
  });

const setup = (ecosystem = false) => {
  const canvas = new EventTarget(),
    win = new EventTarget(),
    doc = new FakeDocument();
  const creature = new Creature(seededRandom(7), 8);
  const ocean = new OceanLife(seededRandom(9));
  ocean.seedIfEmpty();
  const lamp = { visible: false, sets: 0 };
  const scene: InputScene = {
    ecosystem,
    ocean,
    controls: { autoRotate: true },
    pointAt: (x: number, y: number): Vec3 => ({
      x: x / 100 - 1,
      y: 0.5 + y / 1000,
      z: 0,
    }),
    setLight: (_point: Vec3, visible: boolean) => {
      lamp.visible = visible;
      lamp.sets++;
    },
  };
  let pulses = 0;
  const pulse = (): void => {
    if (
      creature.pulse(creature.attracted ? creature.target : creature.position)
    )
      pulses++;
  };
  const dispose = bindCanvasInput(canvas, win, doc, scene, creature, pulse);
  const fire = (type: string, init?: PointerInit): void => {
    canvas.dispatchEvent(pointer(type, init));
  };
  const click = (init: PointerInit = {}): void => {
    fire('pointerdown', init);
    fire('pointerup', init);
  };
  return {
    canvas,
    win,
    doc,
    creature,
    ocean,
    scene,
    lamp,
    fire,
    click,
    dispose,
    pulses: () => pulses,
  };
};

describe('canvas pointer input', () => {
  it('pulses exactly once for a single primary click', () => {
    const t = setup();
    t.click({ x: 150, y: 120 });
    expect(t.pulses()).toBe(1);
    expect(t.creature.ripples).toHaveLength(1);
    expect(t.creature.attracted).toBe(true);
    expect(t.scene.controls.autoRotate).toBe(false);
    t.fire('pointerup', { x: 150, y: 120 });
    expect(t.pulses()).toBe(1);
  });

  it('feeds the aquarium once for a single click and never pulses there', () => {
    const t = setup(true);
    t.click();
    expect(t.ocean.food).toHaveLength(7);
    expect(t.pulses()).toBe(0);
  });

  it('keeps mouse hover guiding the light in solo mode', () => {
    const t = setup();
    t.fire('pointermove', { x: 160, y: 80, buttons: 0 });
    expect(t.creature.attracted).toBe(true);
    expect(t.creature.target.x).toBeCloseTo(0.6);
    expect(t.lamp.visible).toBe(true);
  });

  it('treats a drag as orbit, not a click', () => {
    const t = setup();
    t.fire('pointerdown', { x: 100 });
    t.fire('pointermove', { x: 140 });
    t.fire('pointermove', { x: 101 });
    t.fire('pointerup', { x: 101 });
    expect(t.pulses()).toBe(0);
    expect(t.creature.ripples).toHaveLength(0);
  });

  it('does not feed after an aquarium drag that returns to its origin', () => {
    const t = setup(true);
    t.fire('pointerdown', { x: 100 });
    t.fire('pointermove', { x: 200 });
    t.fire('pointerup', { x: 100 });
    expect(t.ocean.food).toHaveLength(0);
  });

  it('ignores right and middle button presses', () => {
    const t = setup();
    t.click({ button: 2, buttons: 2 });
    t.click({ button: 1, buttons: 4 });
    expect(t.pulses()).toBe(0);
    const a = setup(true);
    a.click({ button: 2, buttons: 2 });
    expect(a.ocean.food).toHaveLength(0);
  });

  it('forfeits a left press once another button is chorded', () => {
    const t = setup();
    t.fire('pointerdown');
    t.fire('pointermove', { buttons: 3 });
    t.fire('pointerup');
    expect(t.pulses()).toBe(0);
  });

  it('never turns a pinch into a pulse or feed and releases the lamp', () => {
    for (const ecosystem of [false, true]) {
      const t = setup(ecosystem);
      t.fire('pointermove', { id: 1, buttons: 0 });
      t.fire('pointerdown', { id: 1, x: 100 });
      t.fire('pointerdown', { id: 2, x: 300, primary: false });
      if (!ecosystem) {
        expect(t.creature.attracted).toBe(false);
        expect(t.lamp.visible).toBe(false);
      }
      t.fire('pointermove', { id: 1, x: 102 });
      t.fire('pointermove', { id: 2, x: 296, primary: false });
      expect(t.creature.attracted).toBe(false);
      t.fire('pointerup', { id: 2, x: 296, primary: false });
      t.fire('pointerup', { id: 1, x: 102 });
      expect(t.pulses()).toBe(0);
      expect(t.ocean.food).toHaveLength(0);
    }
  });

  it('keeps the press origin when a second touch lands and lifts first', () => {
    const t = setup();
    t.fire('pointerdown', { id: 1, x: 100 });
    t.fire('pointerdown', { id: 2, x: 400, primary: false });
    t.fire('pointerup', { id: 1, x: 100 });
    t.fire('pointerup', { id: 2, x: 400, primary: false });
    expect(t.pulses()).toBe(0);
  });

  it('cannot complete a contact with an unrelated pointer-up', () => {
    const t = setup();
    t.fire('pointerdown', { id: 1 });
    t.fire('pointerup', { id: 9 });
    expect(t.pulses()).toBe(0);
    t.fire('pointerup', { id: 1 });
    expect(t.pulses()).toBe(1);
    const a = setup(true);
    a.fire('pointerup', { id: 4 });
    expect(a.ocean.food).toHaveLength(0);
  });

  it('releases attraction and lamp on cancel, blur and hidden page without resetting life', () => {
    const trigger: ((t: ReturnType<typeof setup>) => void)[] = [
      (t) => t.fire('pointercancel'),
      (t) => t.win.dispatchEvent(new Event('blur')),
      (t) => {
        t.doc.visibilityState = 'hidden';
        t.doc.dispatchEvent(new Event('visibilitychange'));
      },
    ];
    for (const end of trigger) {
      const t = setup();
      t.creature.advance(0.5);
      t.click();
      const time = t.creature.time,
        position = { ...t.creature.position },
        ripples = t.creature.ripples.length,
        animals = t.ocean.animals.length;
      t.fire('pointerdown', { x: 120 });
      t.fire('pointermove', { x: 121 });
      expect(t.creature.attracted).toBe(true);
      end(t);
      expect(t.creature.attracted).toBe(false);
      expect(t.lamp.visible).toBe(false);
      t.fire('pointerup', { x: 121 });
      expect(t.pulses()).toBe(1);
      expect(t.creature.time).toBe(time);
      expect(t.creature.position).toEqual(position);
      expect(t.creature.ripples).toHaveLength(ripples);
      expect(t.ocean.animals).toHaveLength(animals);
      t.click({ x: 130 });
      expect(t.pulses()).toBe(2);
    }
  });

  it('does not release on becoming visible again', () => {
    const t = setup();
    t.fire('pointermove', { buttons: 0 });
    t.doc.dispatchEvent(new Event('visibilitychange'));
    expect(t.creature.attracted).toBe(true);
  });

  it('forfeits a press that leaves the canvas and accepts the next click', () => {
    const t = setup();
    t.fire('pointerdown');
    t.fire('pointerleave');
    expect(t.lamp.visible).toBe(false);
    t.fire('pointerup');
    expect(t.pulses()).toBe(0);
    t.click();
    expect(t.pulses()).toBe(1);
  });

  it('accepts a real click after an abandoned pinch', () => {
    const t = setup();
    t.fire('pointerdown', { id: 1 });
    t.fire('pointerdown', { id: 2, primary: false });
    t.fire('pointercancel', { id: 1 });
    t.fire('pointerup', { id: 2, primary: false });
    expect(t.pulses()).toBe(0);
    t.click({ id: 3 });
    expect(t.pulses()).toBe(1);
  });

  it('rejects non-finite projections through the actual clamps', () => {
    const t = setup();
    t.scene.pointAt = () => ({ x: Number.NaN, y: 0, z: 0 });
    t.click();
    expect(t.creature.attracted).toBe(false);
    expect(t.creature.ripples).toHaveLength(1);
    expect(t.creature.ripples[0]!.origin).toEqual(t.creature.position);
  });

  it('removes its listeners on dispose', () => {
    const t = setup();
    t.dispose();
    t.click();
    t.fire('pointermove', { buttons: 0 });
    expect(t.pulses()).toBe(0);
    expect(t.creature.attracted).toBe(false);
  });
});

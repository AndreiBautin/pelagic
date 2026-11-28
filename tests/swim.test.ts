import { describe, expect, it } from 'vitest';
import { vec } from '../src/simulation/math';
import {
  createSwimState,
  idleInput,
  parseSwimBatch,
  runSwimBatch,
  stepSwim,
  SWIM_WORLD,
  type SwimInput,
} from '../src/simulation/swim';
import { fetch as swimFetch } from '../src/server/worker';
import { SwimLink } from '../src/platform/swim-client';
import {
  readSwimSnapshot,
  writeSwimSnapshot,
  type KeyValueStore,
} from '../src/platform/persistence';
import { SwimControls } from '../src/ui/swim-controls';

const stateAt = () => createSwimState(1, 0.02, 0.4, vec(), vec(0, 0.6, 0));

const drive = (forward = 1): SwimInput => ({
  ...idleInput(),
  forward,
  pitch: 0,
  yaw: 0,
});

describe('open-water swim sandbox', () => {
  it('keeps a piloted animal inside the nearby world', () => {
    const state = stateAt();
    const input = drive();
    input.select = 'hammerhead';
    for (let i = 0; i < 400; i++) stepSwim(state, input, 0.05);
    for (const animal of state.animals) {
      expect(Math.abs(animal.x)).toBeLessThanOrEqual(SWIM_WORLD.x);
      expect(Math.abs(animal.z)).toBeLessThanOrEqual(SWIM_WORLD.z);
      expect(animal.y).toBeGreaterThanOrEqual(SWIM_WORLD.yMin);
      expect(animal.y).toBeLessThanOrEqual(SWIM_WORLD.yMax);
    }
    expect(state.animals[2].x).not.toBe(0);
  });

  it('switches instantly and gives each animal its own action', () => {
    const state = stateAt();
    stepSwim(state, { ...drive(), select: 'manta' }, 0.05);
    expect(state.controlled).toBe('manta');
    stepSwim(state, { ...drive(), select: 'hammerhead', action: true }, 0.05);
    expect(state.controlled).toBe('hammerhead');
    expect(state.fired).toBe('hammerhead');
    expect(state.blend).toBe(1);
    stepSwim(state, { ...drive(), select: 'jellyfish', action: true }, 0.05);
    expect(state.controlled).toBe('jellyfish');
    expect(state.fired).toBe('jellyfish');
  });

  it('releases toward the overview and yields when bumped', () => {
    const state = stateAt();
    stepSwim(state, { ...drive(), select: 'jellyfish' }, 0.05);
    const manta = state.animals[1];
    const jelly = state.animals[0];
    manta.x = jelly.x + 0.2;
    manta.y = jelly.y;
    manta.z = jelly.z;
    const before = Math.hypot(
      manta.x - jelly.x,
      manta.y - jelly.y,
      manta.z - jelly.z,
    );
    stepSwim(state, drive(), 0.05);
    const after = Math.hypot(
      manta.x - jelly.x,
      manta.y - jelly.y,
      manta.z - jelly.z,
    );
    expect(after).toBeGreaterThan(before);
    stepSwim(state, { ...idleInput(), release: true }, 0.05);
    expect(state.controlled).toBeNull();
    expect(state.blend).toBeLessThan(1);
  });

  it('rejects oversized batches and out-of-world snapshots', () => {
    const state = stateAt();
    expect(
      parseSwimBatch({
        seq: 1,
        steps: [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05],
        input: idleInput(),
        state,
      }),
    ).toBeNull();
    const escaped = stateAt();
    escaped.animals[0].x = 100;
    expect(
      parseSwimBatch({
        seq: 1,
        steps: [0.05],
        input: idleInput(),
        state: escaped,
      }),
    ).toBeNull();
    const batch = parseSwimBatch({
      seq: 4,
      steps: [0.05, 0.05],
      input: { ...drive(), select: 'manta' },
      state,
    });
    expect(batch).not.toBeNull();
    const next = runSwimBatch(batch!);
    expect(next.revision).toBe(1);
    expect(next.controlled).toBe('manta');
  });
});

describe('swim worker and link', () => {
  it('serves health and computes a real step', async () => {
    const health = await swimFetch(new Request('http://127.0.0.1/api/health'));
    expect(health.status).toBe(200);
    const body = JSON.stringify({
      seq: 3,
      steps: [0.05],
      input: { ...drive(), select: 'manta', action: true },
      state: stateAt(),
    });
    const response = await swimFetch(
      new Request('http://127.0.0.1/api/swim', { method: 'POST', body }),
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      ok: boolean;
      state: { controlled: string; animals: { x: number }[] };
    };
    expect(payload.ok).toBe(true);
    expect(payload.state.controlled).toBe('manta');
    const bad = await swimFetch(
      new Request('http://127.0.0.1/api/swim', {
        method: 'POST',
        body: '{',
      }),
    );
    expect(bad.status).toBe(400);
  });

  it('ignores a stale response and keeps the snapshot when the link fails', async () => {
    const link = new SwimLink(stateAt(), async () => null);
    const moved = link.advance(0.05, { ...drive(), select: 'jellyfish' });
    const x = moved.animals[0].x;
    await link.pump(true);
    expect(link.status).toBe('unavailable');
    expect(link.view.animals[0].x).toBeCloseTo(x, 5);
    expect(link.accept(1, stateAt())).toBe(false);
    expect(link.view.controlled).toBe('jellyfish');
    link.hidden = true;
    const hiddenX = link.view.animals[0].x;
    link.advance(0.05, drive());
    expect(link.view.animals[0].x).toBe(hiddenX);
  });
});

describe('swim persistence and keys', () => {
  it('round-trips the last valid snapshot and ignores a corrupt record', () => {
    const memory = new Map<string, string>();
    const store: KeyValueStore = {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => {
        memory.set(key, value);
      },
    };
    const state = stateAt();
    state.freed = true;
    state.animals[1].x = 3;
    expect(writeSwimSnapshot(store, state)).toBe(true);
    expect(readSwimSnapshot(store)?.animals[1].x).toBe(3);
    memory.set('pelagic.swim.v1', '{');
    expect(readSwimSnapshot(store)).toBeNull();
    store.setItem = () => {
      throw new Error('quota');
    };
    expect(writeSwimSnapshot(store, state)).toBe(false);
  });

  it('selects from keys, swims while held, and drops ownership on release', () => {
    const target = new EventTarget();
    const controls = new SwimControls();
    controls.bind(target);
    const press = (code: string, key: string): void => {
      const event = new Event('keydown');
      Object.assign(event, {
        code,
        key,
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        isComposing: false,
      });
      target.dispatchEvent(event);
    };
    press('Digit2', '2');
    press('KeyW', 'w');
    const first = controls.read();
    expect(first.select).toBe('manta');
    expect(first.forward).toBe(1);
    const held = controls.read();
    expect(held.select).toBeNull();
    expect(held.forward).toBe(1);
    controls.look(10, 0);
    expect(controls.read().yaw).toBeLessThan(0);
    controls.releaseOwnership();
    expect(controls.read().forward).toBe(0);
  });
});

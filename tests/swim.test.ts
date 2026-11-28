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
import {
  readBoundedJson,
  SWIM_BACKLOG,
  SwimLink,
  type SwimResponse,
} from '../src/platform/swim-client';
import {
  readSwimSnapshot,
  writeSwimSnapshot,
  type KeyValueStore,
} from '../src/platform/persistence';
import { SwimControls } from '../src/ui/swim-controls';
import { bindShortcuts } from '../src/ui/keyboard';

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
    const previous = state.blend;
    for (let i = 0; i < 80; i++) stepSwim(state, idleInput(), 0.05);
    expect(state.controlled).toBeNull();
    expect(state.blend).toBeLessThan(previous);
    expect(state.blend).toBe(0);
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
      new Request('http://127.0.0.1/api/swim', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const payload = (await response.json()) as {
      ok: boolean;
      state: { controlled: string; animals: { x: number }[] };
    };
    expect(payload.ok).toBe(true);
    expect(payload.state.controlled).toBe('manta');
    const bad = await swimFetch(
      new Request('http://127.0.0.1/api/swim', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{',
      }),
    );
    expect(bad.status).toBe(400);
    expect(health.headers.get('cache-control')).toBe('no-store');
  });

  it('stops reading past the body cap and rejects foreign origins', async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        if (pulled > 20) throw new Error('reader kept going');
        controller.enqueue(new Uint8Array(1000));
      },
    });
    const oversized = await swimFetch(
      new Request('http://127.0.0.1/api/swim', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: stream,
        duplex: 'half',
      } as RequestInit),
    );
    expect(oversized.status).toBe(413);
    expect(pulled).toBeLessThan(20);
    const foreign = await swimFetch(
      new Request('http://127.0.0.1/api/swim', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: 'https://evil.example',
        },
        body: '{}',
      }),
    );
    expect(foreign.status).toBe(403);
    const media = await swimFetch(
      new Request('http://127.0.0.1/api/swim', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: '{}',
      }),
    );
    expect(media.status).toBe(415);
    const broken = new ReadableStream({
      pull(controller) {
        controller.error(new Error('cut'));
      },
    });
    const failed = await swimFetch(
      new Request('http://127.0.0.1/api/swim', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: broken,
        duplex: 'half',
      } as RequestInit),
    );
    expect(failed.status).toBe(400);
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

  it('coalesces short frames, fires one pulse, and drops a late body', async () => {
    const bodies: string[] = [];
    const link = new SwimLink(stateAt(), async (body) => {
      bodies.push(body);
      const response = await swimFetch(
        new Request('http://127.0.0.1/api/swim', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
        }),
      );
      return (await response.json()) as SwimResponse;
    });
    const first = { ...drive(), select: 'hammerhead' as const, action: true };
    for (let i = 0; i < 40; i++)
      link.advance(1 / 240, i === 0 ? first : drive());
    await link.pump(true);
    expect(link.status).toBe('live');
    const sent = JSON.parse(bodies[0] ?? '{}') as {
      steps: number[];
      inputs: { action: boolean; select: string | null }[];
    };
    expect(sent.steps.every((step) => step >= 1 / 120 - 1e-8)).toBe(true);
    expect(sent.inputs.filter((item) => item.action).length).toBe(1);
    expect(
      sent.inputs.filter((item) => item.select === 'hammerhead').length,
    ).toBe(1);
    const age = link.view.animals[2].action;
    link.advance(0.05, { ...drive(), action: true });
    link.advance(0.05, { ...drive(), action: true });
    expect(link.view.animals[2].action).toBeGreaterThan(age);

    let finish: (value: SwimResponse | null) => void = () => undefined;
    const slow = new SwimLink(
      stateAt(),
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    slow.advance(0.05, { ...drive(), select: 'jellyfish' });
    const flight = slow.pump(true);
    for (let i = 0; i < 80; i++) slow.advance(0.05, drive());
    expect(slow.backlog).toBeLessThanOrEqual(SWIM_BACKLOG);
    const z = slow.view.animals[0].z;
    slow.suspend();
    finish({ ok: true, seq: 1, state: stateAt() });
    await flight;
    expect(slow.status).not.toBe('live');
    expect(slow.view.animals[0].z).toBeCloseTo(z, 5);
    expect(slow.backlog).toBe(0);
    slow.hidden = false;
    slow.advance(0.05, drive());
    expect(slow.view.animals[0].z).not.toBeCloseTo(z, 5);
  });

  it('times out without marking a dead link live and ignores a disposed response', async () => {
    const link = new SwimLink(
      stateAt(),
      (_body, signal) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => resolve(null));
        }),
      20,
    );
    link.advance(0.05, { ...drive(), select: 'manta' });
    const x = link.view.animals[1].x;
    await link.pump(true);
    expect(link.status).toBe('unavailable');
    expect(link.view.animals[1].x).toBeCloseTo(x, 5);
    expect(link.backlog).toBe(0);

    let finish: (value: SwimResponse | null) => void = () => undefined;
    const closed = new SwimLink(
      stateAt(),
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    closed.advance(0.05, { ...drive(), select: 'jellyfish', action: true });
    const flight = closed.pump(true);
    closed.close();
    finish({ ok: true, seq: 1, state: stateAt() });
    await flight;
    expect(closed.status).not.toBe('live');
    const kept = closed.view.animals[0].x;
    closed.advance(0.05, drive());
    expect(closed.view.animals[0].x).toBe(kept);

    let late: (value: SwimResponse | null) => void = () => undefined;
    const returning = new SwimLink(
      stateAt(),
      () =>
        new Promise((resolve) => {
          late = resolve;
        }),
    );
    returning.advance(0.05, { ...drive(), select: 'jellyfish' });
    const open = returning.pump(true);
    returning.abandon();
    returning.advance(0.05, { ...idleInput(), release: true });
    expect(returning.view.controlled).toBeNull();
    expect(returning.view.blend).toBeLessThan(1);
    const keptBlend = returning.view.blend;
    late({
      ok: true,
      seq: 1,
      state: { ...stateAt(), controlled: 'jellyfish', blend: 1, freed: true },
    });
    await open;
    expect(returning.status).not.toBe('live');
    expect(returning.view.controlled).toBeNull();
    expect(returning.view.blend).toBeCloseTo(keptBlend, 5);

    const huge = new Response(
      JSON.stringify({ ok: true, pad: 'x'.repeat(9000) }),
    );
    expect(await readBoundedJson(huge)).toBeNull();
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

  it('selects from key or numpad events and Escape releases once', () => {
    const target = new EventTarget();
    const controls = new SwimControls();
    controls.bind(target);
    const press = (
      init: Record<string, unknown>,
      node: EventTarget = target,
    ): void => {
      const event = new Event('keydown', { cancelable: true });
      Object.assign(event, {
        code: '',
        key: '',
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        isComposing: false,
        ...init,
      });
      if (node !== target)
        Object.defineProperty(event, 'target', { value: node });
      target.dispatchEvent(event);
    };
    press({ key: '2' });
    expect(controls.read().select).toBe('manta');
    press({ code: 'Numpad3', key: '3' });
    expect(controls.read().select).toBe('hammerhead');
    press({ key: '1', code: 'Digit1', repeat: true });
    expect(controls.read().select).toBeNull();
    press({ key: '1', ctrlKey: true });
    expect(controls.read().select).toBeNull();
    press({ key: '3' }, { tagName: 'INPUT' } as unknown as EventTarget);
    expect(controls.read().select).toBeNull();
    press({ key: 'w' });
    expect(controls.read().forward).toBe(1);
    const lift = new Event('keyup');
    Object.assign(lift, { key: 'w', code: '' });
    target.dispatchEvent(lift);
    expect(controls.read().forward).toBe(0);

    let escapes = 0;
    const keys = new EventTarget();
    bindShortcuts(keys, {
      escape: () => {
        escapes++;
        return true;
      },
      hide: () => undefined,
      sound: () => undefined,
      fullscreen: () => undefined,
      pulse: () => undefined,
    });
    const escape = new Event('keydown');
    Object.assign(escape, {
      key: '',
      code: 'Escape',
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      isComposing: false,
    });
    keys.dispatchEvent(escape);
    Object.assign(escape, { repeat: true });
    keys.dispatchEvent(escape);
    expect(escapes).toBe(1);
  });
});

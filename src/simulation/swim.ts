import { clamp, vec, type Vec3 } from './math';
import { sampleScenicCompanion, type CompanionPose } from './open-water';

/** Animals that can be picked. Order is the snapshot order. */
export const SWIM_SPECIES = ['jellyfish', 'manta', 'hammerhead'] as const;
export type SwimSpecies = (typeof SWIM_SPECIES)[number];

/** Nearby water that still contains the enlarged scenic paths. */
export const SWIM_WORLD = {
  x: 12,
  z: 12,
  yMin: -3.5,
  yMax: 6.5,
} as const;

export const SWIM_LIMITS = {
  maxSteps: 6,
  maxElapsed: 0.25,
  maxStep: 0.05,
  minStep: 1 / 120,
  maxBody: 8192,
  actionGap: 0.55,
  returnSeconds: 1.7,
} as const;

const BODY: Record<
  SwimSpecies,
  { radius: number; cruise: number; boost: number; boostTime: number }
> = {
  jellyfish: { radius: 1.35, cruise: 1.15, boost: 1.22, boostTime: 0.75 },
  manta: { radius: 2.75, cruise: 2.05, boost: 1.9, boostTime: 1.15 },
  hammerhead: { radius: 2.2, cruise: 2.5, boost: 2.45, boostTime: 0.5 },
};

export interface SwimAnimal {
  species: SwimSpecies;
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  bank: number;
  speed: number;
  /** Seconds since the signature action. Large means idle. */
  action: number;
}

export interface SwimState {
  time: number;
  revision: number;
  phase: number;
  heightPhase: number;
  /** Jelly center the companions were authored around. */
  centerX: number;
  centerY: number;
  centerZ: number;
  controlled: SwimSpecies | null;
  /** 1 while chasing, easing to 0 after release. */
  blend: number;
  /** True after the player has left the authored paths. */
  freed: boolean;
  /** Species whose signature action fired on the last step, else null. */
  fired: SwimSpecies | null;
  animals: [SwimAnimal, SwimAnimal, SwimAnimal];
}

export interface SwimInput {
  select: SwimSpecies | null;
  /** True asks to release. Select wins when both are set. */
  release: boolean;
  yaw: number;
  pitch: number;
  forward: number;
  strafe: number;
  vertical: number;
  action: boolean;
}

export const idleInput = (): SwimInput => ({
  select: null,
  release: false,
  yaw: 0,
  pitch: 0,
  forward: 0,
  strafe: 0,
  vertical: 0,
  action: false,
});

const animal = (
  species: SwimSpecies,
  x: number,
  y: number,
  z: number,
  hx = 0,
  hy = 0,
  hz = 1,
): SwimAnimal => ({
  species,
  x,
  y,
  z,
  hx,
  hy,
  hz,
  bank: 0,
  speed: 0,
  action: 100,
});

/** Scenic jelly destination used by Creature when it is not attracted. */
export function scenicJelly(time: number, center: Vec3): Vec3 {
  return vec(
    center.x + Math.sin(time * 0.17) * 0.36,
    center.y + 0.55 + Math.sin(time * 0.29) * 0.22 - 0.65,
    center.z + Math.sin(time * 0.13) * 0.2,
  );
}

export function createSwimState(
  time: number,
  phase: number,
  heightPhase: number,
  center: Vec3,
  jelly: Vec3,
): SwimState {
  const manta = scenicPose('manta', time, phase, heightPhase, center);
  const shark = scenicPose('hammerhead', time, phase, heightPhase, center);
  const state: SwimState = {
    time,
    revision: 0,
    phase,
    heightPhase,
    centerX: center.x,
    centerY: center.y,
    centerZ: center.z,
    controlled: null,
    blend: 0,
    freed: false,
    fired: null,
    animals: [
      animal('jellyfish', jelly.x, jelly.y, jelly.z),
      animal(
        'manta',
        manta.position.x,
        manta.position.y,
        manta.position.z,
        manta.heading.x,
        manta.heading.y,
        manta.heading.z,
      ),
      animal(
        'hammerhead',
        shark.position.x,
        shark.position.y,
        shark.position.z,
        shark.heading.x,
        shark.heading.y,
        shark.heading.z,
      ),
    ],
  };
  const mantaAnimal = state.animals[1];
  const sharkAnimal = state.animals[2];
  mantaAnimal.bank = manta.bank;
  sharkAnimal.bank = shark.bank;
  return state;
}

export function cloneSwim(state: SwimState): SwimState {
  return {
    ...state,
    animals: [
      { ...state.animals[0] },
      { ...state.animals[1] },
      { ...state.animals[2] },
    ],
  };
}

const scratch = {
  manta: {
    species: 'manta' as const,
    position: vec(),
    heading: vec(0, 0, 1),
    bank: 0,
    scale: 1.05,
  },
  hammerhead: {
    species: 'hammerhead' as const,
    position: vec(),
    heading: vec(0, 0, 1),
    bank: 0,
    scale: 1.45,
  },
};

function scenicPose(
  species: 'manta' | 'hammerhead',
  time: number,
  phase: number,
  heightPhase: number,
  center: Vec3,
): CompanionPose {
  const pose = scratch[species];
  sampleScenicCompanion(pose, time, phase, heightPhase, center);
  return pose;
}

function homeOf(state: SwimState, species: SwimSpecies, out: Vec3): Vec3 {
  const center = vec(state.centerX, state.centerY, state.centerZ);
  if (species === 'jellyfish') {
    const jelly = scenicJelly(state.time, center);
    out.x = jelly.x;
    out.y = jelly.y + 0.65;
    out.z = jelly.z;
    return out;
  }
  const pose = scenicPose(
    species,
    state.time,
    state.phase,
    state.heightPhase,
    center,
  );
  out.x = pose.position.x;
  out.y = pose.position.y;
  out.z = pose.position.z;
  return out;
}

function look(yaw: number, pitch: number, out: SwimAnimal): void {
  const cp = Math.cos(pitch);
  out.hx = Math.sin(yaw) * cp;
  out.hy = Math.sin(pitch);
  out.hz = Math.cos(yaw) * cp;
}

function normalize(animalState: SwimAnimal): void {
  const length = Math.hypot(animalState.hx, animalState.hy, animalState.hz);
  if (length < 1e-6) {
    animalState.hx = 0;
    animalState.hy = 0;
    animalState.hz = 1;
    return;
  }
  animalState.hx /= length;
  animalState.hy /= length;
  animalState.hz /= length;
}

function contain(animalState: SwimAnimal): void {
  const x = clamp(animalState.x, -SWIM_WORLD.x, SWIM_WORLD.x);
  const y = clamp(animalState.y, SWIM_WORLD.yMin, SWIM_WORLD.yMax);
  const z = clamp(animalState.z, -SWIM_WORLD.z, SWIM_WORLD.z);
  if (x !== animalState.x) animalState.hx *= 0.2;
  if (y !== animalState.y) animalState.hy *= 0.2;
  if (z !== animalState.z) animalState.hz *= 0.2;
  animalState.x = x;
  animalState.y = y;
  animalState.z = z;
  normalize(animalState);
}

function separate(state: SwimState, dt: number): void {
  const animals = state.animals;
  for (let i = 0; i < animals.length; i++) {
    for (let j = i + 1; j < animals.length; j++) {
      const a = animals[i];
      const b = animals[j];
      if (!a || !b) continue;
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let dz = a.z - b.z;
      let dist = Math.hypot(dx, dy, dz);
      const avoid = (BODY[a.species].radius + BODY[b.species].radius) * 0.92;
      const bump = (BODY[a.species].radius + BODY[b.species].radius) * 0.42;
      if (dist < 1e-4) {
        dx = 1;
        dy = 0;
        dz = 0;
        dist = 1;
      }
      if (dist >= avoid) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;
      const push = ((avoid - dist) / avoid) * 2.4 * dt;
      const bumpPush = dist < bump ? (bump - dist) * 0.55 : 0;
      const mag = push + bumpPush;
      a.x += nx * mag;
      a.y += ny * mag;
      a.z += nz * mag;
      b.x -= nx * mag;
      b.y -= ny * mag;
      b.z -= nz * mag;
      if (a.species !== state.controlled) {
        a.hx += nx * 0.45;
        a.hy += ny * 0.45;
        a.hz += nz * 0.45;
        normalize(a);
      }
      if (b.species !== state.controlled) {
        b.hx -= nx * 0.45;
        b.hy -= ny * 0.45;
        b.hz -= nz * 0.45;
        normalize(b);
      }
    }
  }
}

function steerHome(state: SwimState, subject: SwimAnimal, dt: number): void {
  const home = homeOf(state, subject.species, vec());
  let dx = home.x - subject.x;
  let dy = home.y - subject.y;
  let dz = home.z - subject.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 1e-4) {
    dx /= dist;
    dy /= dist;
    dz /= dist;
    const gain = state.controlled === null ? 1.6 : 0.35;
    subject.hx += dx * gain * dt;
    subject.hy += dy * gain * dt;
    subject.hz += dz * gain * dt;
    normalize(subject);
  }
  const cruise = 1.15;
  subject.speed +=
    (Math.min(cruise, dist) - subject.speed) * Math.min(1, dt * 2);
  subject.x += subject.hx * subject.speed * dt;
  subject.y += subject.hy * subject.speed * dt;
  subject.z += subject.hz * subject.speed * dt;
  subject.bank += -subject.bank * Math.min(1, dt * 2);
}

function pilot(subject: SwimAnimal, input: SwimInput, dt: number): void {
  const body = BODY[subject.species];
  const wish = {
    hx: subject.hx,
    hy: subject.hy,
    hz: subject.hz,
    species: subject.species,
    x: 0,
    y: 0,
    z: 0,
    bank: 0,
    speed: 0,
    action: 0,
  };
  look(input.yaw, input.pitch, wish);
  const turn = 1 - Math.exp(-dt * 3.2);
  subject.hx += (wish.hx - subject.hx) * turn;
  subject.hy += (wish.hy - subject.hy) * turn;
  subject.hz += (wish.hz - subject.hz) * turn;
  normalize(subject);
  let boost = 1;
  if (subject.action < body.boostTime) boost = body.boost;
  const forward = clamp(input.forward, -1, 1);
  const target = body.cruise * (0.35 + 0.65 * Math.max(0, forward)) * boost;
  const reverse = forward < 0 ? forward * body.cruise * 0.45 : 0;
  subject.speed += (target + reverse - subject.speed) * Math.min(1, dt * 3);
  const rx = subject.hz;
  const ry = 0;
  const rz = -subject.hx;
  const side = Math.hypot(rx, ry, rz) || 1;
  const strafe = clamp(input.strafe, -1, 1) * body.cruise * 0.7 * dt;
  const heave = clamp(input.vertical, -1, 1) * body.cruise * 0.65 * dt;
  subject.x += subject.hx * subject.speed * dt + (rx / side) * strafe;
  subject.y += subject.hy * subject.speed * dt + heave;
  subject.z += subject.hz * subject.speed * dt + (rz / side) * strafe;
  const bankWish = clamp(
    -strafe * 8 - wish.hx * subject.hz + wish.hz * subject.hx,
    -0.45,
    0.45,
  );
  subject.bank += (bankWish - subject.bank) * Math.min(1, dt * 4);
}

function snapScenic(state: SwimState): boolean {
  const center = vec(state.centerX, state.centerY, state.centerZ);
  const homes = SWIM_SPECIES.map((species) => homeOf(state, species, vec()));
  const close = state.animals.every((subject, index) => {
    const home = homes[index];
    if (!home) return false;
    return (
      Math.hypot(subject.x - home.x, subject.y - home.y, subject.z - home.z) <
      0.4
    );
  });
  if (!close) return false;
  for (let i = 0; i < state.animals.length; i++) {
    const subject = state.animals[i];
    const home = homes[i];
    if (!subject || !home) continue;
    subject.x = home.x;
    subject.y = home.y;
    subject.z = home.z;
    subject.speed = 0;
    if (subject.species !== 'jellyfish') {
      const pose = scenicPose(
        subject.species,
        state.time,
        state.phase,
        state.heightPhase,
        center,
      );
      subject.hx = pose.heading.x;
      subject.hy = pose.heading.y;
      subject.hz = pose.heading.z;
      subject.bank = pose.bank;
    }
  }
  state.freed = false;
  return true;
}

/**
 * One authoritative motion step. Mutates `state`.
 * Scenic paths hold until `freed`. While someone is controlled, the others
 * yield and separate instead of staying on those paths.
 */
export function stepSwim(
  state: SwimState,
  input: SwimInput,
  dt: number,
): SwimState {
  state.fired = null;
  if (!Number.isFinite(dt) || dt <= 0 || dt > SWIM_LIMITS.maxStep) return state;
  state.time += dt;
  if (input.select) {
    state.controlled = input.select;
    state.freed = true;
    state.blend = 1;
  } else if (input.release && state.controlled) {
    state.controlled = null;
  }
  if (state.controlled) state.blend = 1;
  else state.blend = Math.max(0, state.blend - dt / SWIM_LIMITS.returnSeconds);

  const active = state.controlled
    ? state.animals.find((item) => item.species === state.controlled)
    : undefined;
  if (active && input.action && active.action >= SWIM_LIMITS.actionGap) {
    active.action = 0;
    state.fired = active.species;
  }
  for (const subject of state.animals)
    subject.action = Math.min(100, subject.action + dt);

  if (!state.freed) return state;

  for (const subject of state.animals) {
    if (subject.species === state.controlled && active)
      pilot(subject, input, dt);
    else steerHome(state, subject, dt);
  }
  separate(state, dt);
  for (const subject of state.animals) contain(subject);
  if (state.controlled === null && state.blend <= 0) snapScenic(state);
  return state;
}

function finiteAnimal(value: unknown): value is SwimAnimal {
  if (!value || typeof value !== 'object') return false;
  const animalState = value as SwimAnimal;
  if (!SWIM_SPECIES.includes(animalState.species)) return false;
  const numbers = [
    animalState.x,
    animalState.y,
    animalState.z,
    animalState.hx,
    animalState.hy,
    animalState.hz,
    animalState.bank,
    animalState.speed,
    animalState.action,
  ];
  if (!numbers.every((item) => Number.isFinite(item))) return false;
  if (Math.abs(animalState.x) > SWIM_WORLD.x + 0.6) return false;
  if (
    animalState.y < SWIM_WORLD.yMin - 0.6 ||
    animalState.y > SWIM_WORLD.yMax + 0.6
  )
    return false;
  if (Math.abs(animalState.z) > SWIM_WORLD.z + 0.6) return false;
  const length = Math.hypot(animalState.hx, animalState.hy, animalState.hz);
  if (length < 0.5 || length > 1.5) return false;
  if (Math.abs(animalState.bank) > 1.2) return false;
  if (animalState.speed < -4 || animalState.speed > 12) return false;
  if (animalState.action < 0 || animalState.action > 100) return false;
  return true;
}

/** Rejects malformed, oversized and out-of-world snapshots. */
export function parseSwimState(value: unknown): SwimState | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as SwimState;
  if (!Number.isFinite(raw.time) || raw.time < 0 || raw.time > 1e7) return null;
  if (!Number.isInteger(raw.revision) || raw.revision < 0 || raw.revision > 1e9)
    return null;
  if (!Number.isFinite(raw.phase) || !Number.isFinite(raw.heightPhase))
    return null;
  if (
    ![raw.centerX, raw.centerY, raw.centerZ].every(
      (item) => Number.isFinite(item) && Math.abs(item) < 8,
    )
  )
    return null;
  if (raw.controlled !== null && !SWIM_SPECIES.includes(raw.controlled))
    return null;
  if (!Number.isFinite(raw.blend) || raw.blend < 0 || raw.blend > 1)
    return null;
  if (typeof raw.freed !== 'boolean') return null;
  if (raw.fired !== null && !SWIM_SPECIES.includes(raw.fired)) return null;
  if (!Array.isArray(raw.animals) || raw.animals.length !== 3) return null;
  if (!raw.animals.every(finiteAnimal)) return null;
  const species = raw.animals.map((item) => item.species);
  if (species.join() !== SWIM_SPECIES.join()) return null;
  return cloneSwim({
    time: raw.time,
    revision: raw.revision,
    phase: raw.phase,
    heightPhase: raw.heightPhase,
    centerX: raw.centerX,
    centerY: raw.centerY,
    centerZ: raw.centerZ,
    controlled: raw.controlled,
    blend: raw.blend,
    freed: raw.freed,
    fired: null,
    animals: raw.animals,
  });
}

export function parseSwimInput(value: unknown): SwimInput | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as SwimInput;
  if (raw.select !== null && !SWIM_SPECIES.includes(raw.select)) return null;
  if (typeof raw.release !== 'boolean' || typeof raw.action !== 'boolean')
    return null;
  const axes = [raw.yaw, raw.pitch, raw.forward, raw.strafe, raw.vertical];
  if (!axes.every((item) => Number.isFinite(item))) return null;
  return {
    select: raw.select,
    release: raw.release,
    yaw: clamp(raw.yaw, -Math.PI, Math.PI),
    pitch: clamp(raw.pitch, -0.75, 0.9),
    forward: clamp(raw.forward, -1, 1),
    strafe: clamp(raw.strafe, -1, 1),
    vertical: clamp(raw.vertical, -1, 1),
    action: raw.action,
  };
}

export interface SwimBatch {
  seq: number;
  steps: number[];
  /** One command per step. A single `input` is copied when `inputs` is absent. */
  inputs: SwimInput[];
  state: SwimState;
  input: SwimInput;
}

export function parseSwimBatch(value: unknown): SwimBatch | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as SwimBatch;
  if (!Number.isInteger(raw.seq) || raw.seq < 0 || raw.seq > 1e15) return null;
  if (
    !Array.isArray(raw.steps) ||
    raw.steps.length < 1 ||
    raw.steps.length > SWIM_LIMITS.maxSteps
  )
    return null;
  let elapsed = 0;
  for (const step of raw.steps) {
    if (
      !Number.isFinite(step) ||
      step < SWIM_LIMITS.minStep ||
      step > SWIM_LIMITS.maxStep
    )
      return null;
    elapsed += step;
  }
  if (elapsed > SWIM_LIMITS.maxElapsed + 1e-6) return null;
  const state = parseSwimState(raw.state);
  const input = parseSwimInput(raw.input);
  if (!state || !input) return null;
  const inputs: SwimInput[] = [];
  if (Array.isArray(raw.inputs)) {
    if (raw.inputs.length !== raw.steps.length) return null;
    for (const item of raw.inputs) {
      const parsed = parseSwimInput(item);
      if (!parsed) return null;
      inputs.push(parsed);
    }
  } else {
    for (let i = 0; i < raw.steps.length; i++) inputs.push(input);
  }
  return { seq: raw.seq, steps: raw.steps.slice(), inputs, state, input };
}

/** Applies a validated batch. Action is consumed on the first step only. */
export function runSwimBatch(batch: SwimBatch): SwimState {
  const state = batch.state;
  for (let i = 0; i < batch.steps.length; i++) {
    stepSwim(state, batch.inputs[i] ?? batch.input, batch.steps[i]!);
  }
  state.revision += 1;
  state.fired = null;
  return state;
}

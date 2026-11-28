import * as THREE from 'three';
import type { Creature, Filament } from '../simulation/creature';
import {
  filamentLaceFragment,
  filamentLaceVertex,
  filamentSpectralFragment,
  filamentSpectralVertex,
} from './jellyfish-filament-shader';

const THREAD_SIDES = 5;
const TENDRIL_SIDES = 3;
const TENDRILS_PER_ARM = 4;
const RIBBON_LANES = 11;
const ORAL_MOTES_PER_SEGMENT = 12;
const MARGINAL_MOTES_PER_SEGMENT = 2;

export interface FilamentUniforms {
  uTime: { value: number };
  uGlow: { value: number };
  uPulseAge: { value: number };
  uTint: { value: THREE.Color };
  uPixelRatio: { value: number };
}

export interface FilamentSpan {
  filament: number;
  /** Chain sample a decoration grows from. Full chains use 0. */
  sample: number;
  samples: number;
  lanes: number;
  vertexStart: number;
  /** 0 thread, 2 ribbon, 3 sheer. */
  kind: number;
  sign: number;
}

interface MeshPlan {
  vertexCount: number;
  indices: Uint32Array;
  along: Float32Array;
  strand: Float32Array;
  lane: Float32Array;
  kind: Float32Array;
  shade: Float32Array;
  spans: FilamentSpan[];
}

/** Seeded motes. Each one stores the chain segment it decorates. */
export interface SpectralField {
  count: number;
  filament: Uint16Array;
  sample: Uint16Array;
  mix: Float32Array;
  along: Float32Array;
  shade: Float32Array;
  oral: Float32Array;
  nx: Float32Array;
  bx: Float32Array;
  size: Float32Array;
  gain: Float32Array;
}

export interface FilamentPlan {
  jitters: Float32Array;
  shades: Float32Array;
  threads: MeshPlan;
  oral: MeshPlan;
  motes: SpectralField;
}

export interface FilamentBudget {
  vertices: number;
  drawCalls: number;
}

const emptyMesh = (): MeshPlan => ({
  vertexCount: 0,
  indices: new Uint32Array(0),
  along: new Float32Array(0),
  strand: new Float32Array(0),
  lane: new Float32Array(0),
  kind: new Float32Array(0),
  shade: new Float32Array(0),
  spans: [],
});

const emptyField = (): SpectralField => ({
  count: 0,
  filament: new Uint16Array(0),
  sample: new Uint16Array(0),
  mix: new Float32Array(0),
  along: new Float32Array(0),
  shade: new Float32Array(0),
  oral: new Float32Array(0),
  nx: new Float32Array(0),
  bx: new Float32Array(0),
  size: new Float32Array(0),
  gain: new Float32Array(0),
});

function indexCount(samples: number, lanes: number, loop: boolean): number {
  if (samples < 2 || lanes < 2) return 0;
  return (samples - 1) * (loop ? lanes : lanes - 1) * 6;
}

function appendStrip(
  indices: Uint32Array,
  cursor: { value: number },
  vertexStart: number,
  samples: number,
  lanes: number,
  loop: boolean,
): void {
  if (samples < 2 || lanes < 2) return;
  const across = loop ? lanes : lanes - 1;
  for (let j = 0; j < samples - 1; j++) {
    for (let s = 0; s < across; s++) {
      const a = vertexStart + j * lanes + s;
      const b = vertexStart + j * lanes + (loop ? (s + 1) % lanes : s + 1);
      const c = a + lanes;
      const d = loop
        ? vertexStart + (j + 1) * lanes + ((s + 1) % lanes)
        : b + lanes;
      const at = cursor.value;
      indices[at] = a;
      indices[at + 1] = c;
      indices[at + 2] = b;
      indices[at + 3] = b;
      indices[at + 4] = c;
      indices[at + 5] = d;
      cursor.value += 6;
    }
  }
}

function ribbonWidth(t: number, jitter: number): number {
  const belly = Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)) ** 0.85;
  const slow = 1 + 0.12 * Math.sin(t * 2.2 + jitter * 5.1);
  return 0.24 * belly * slow * (0.45 + 0.55 * (1 - t) ** 0.55);
}

/** One side of each oral arm carries the silhouette. */
function ribbonSide(u: number, shade: number): number {
  return u < 0 ? 0.34 + 0.12 * shade : 1;
}

type Draft = Omit<FilamentSpan, 'vertexStart'> & {
  loop: boolean;
  along: number | undefined;
};

function compileMesh(drafts: Draft[], shades: Float32Array): MeshPlan {
  let vertexCount = 0;
  let triangles = 0;
  for (const draft of drafts) {
    vertexCount += draft.samples * draft.lanes;
    triangles += indexCount(draft.samples, draft.lanes, draft.loop);
  }
  const mesh = emptyMesh();
  mesh.vertexCount = vertexCount;
  mesh.indices = new Uint32Array(triangles);
  mesh.along = new Float32Array(vertexCount);
  mesh.strand = new Float32Array(vertexCount);
  mesh.lane = new Float32Array(vertexCount);
  mesh.kind = new Float32Array(vertexCount);
  mesh.shade = new Float32Array(vertexCount);
  const cursor = { value: 0 };
  let vertexStart = 0;
  for (const draft of drafts) {
    mesh.spans.push({
      filament: draft.filament,
      sample: draft.sample,
      samples: draft.samples,
      lanes: draft.lanes,
      vertexStart,
      kind: draft.kind,
      sign: draft.sign,
    });
    for (let j = 0; j < draft.samples; j++) {
      for (let s = 0; s < draft.lanes; s++) {
        const vertex = vertexStart + j * draft.lanes + s;
        mesh.along[vertex] =
          draft.along ?? (draft.samples === 1 ? 0 : j / (draft.samples - 1));
        mesh.strand[vertex] = draft.filament;
        mesh.lane[vertex] = draft.loop
          ? s / draft.lanes
          : draft.lanes === 1
            ? 0
            : (s / (draft.lanes - 1)) * 2 - 1;
        mesh.kind[vertex] = draft.kind;
        mesh.shade[vertex] = shades[draft.filament] ?? 0;
      }
    }
    appendStrip(
      mesh.indices,
      cursor,
      vertexStart,
      draft.samples,
      draft.lanes,
      draft.loop,
    );
    vertexStart += draft.samples * draft.lanes;
  }
  return mesh;
}

function moteCount(filaments: readonly Filament[]): number {
  let count = 0;
  for (const filament of filaments) {
    const segments = filament.points.length - 1;
    if (segments < 1) continue;
    count +=
      segments *
      (filament.oral ? ORAL_MOTES_PER_SEGMENT : MARGINAL_MOTES_PER_SEGMENT);
  }
  return count;
}

function planMotes(
  filaments: readonly Filament[],
  jitters: Float32Array,
  shades: Float32Array,
  random: () => number,
): SpectralField {
  const count = moteCount(filaments);
  const field = emptyField();
  if (count === 0) return field;
  field.count = count;
  field.filament = new Uint16Array(count);
  field.sample = new Uint16Array(count);
  field.mix = new Float32Array(count);
  field.along = new Float32Array(count);
  field.shade = new Float32Array(count);
  field.oral = new Float32Array(count);
  field.nx = new Float32Array(count);
  field.bx = new Float32Array(count);
  field.size = new Float32Array(count);
  field.gain = new Float32Array(count);
  let cursor = 0;
  filaments.forEach((filament, index) => {
    const samples = filament.points.length;
    const segments = samples - 1;
    if (segments < 1) return;
    const per = filament.oral
      ? ORAL_MOTES_PER_SEGMENT
      : MARGINAL_MOTES_PER_SEGMENT;
    const shade = shades[index] ?? 0;
    const jitter = jitters[index] ?? 0;
    for (let segment = 0; segment < segments; segment++) {
      for (let k = 0; k < per; k++) {
        const mix = random();
        const roll = random() * 2 - 1;
        const t = (segment + mix) / segments;
        const clustered = Math.sign(roll) * Math.abs(roll) ** 0.62;
        const sway = Math.sin(segment * 0.31 + k * 1.7 + shade * 6.2);
        const u = Math.max(-1, Math.min(1, clustered * 0.72 + sway * 0.28));
        const width = filament.oral
          ? ribbonWidth(t, jitter) * ribbonSide(u, shade)
          : 0.004;
        field.filament[cursor] = index;
        field.sample[cursor] = segment;
        field.mix[cursor] = mix;
        field.along[cursor] = t;
        field.shade[cursor] = shade;
        field.oral[cursor] = filament.oral ? 1 : 0;
        field.nx[cursor] =
          (random() * 2 - 1) * (filament.oral ? 0.012 : 0.0016) * (0.25 + t);
        field.bx[cursor] = u * width;
        const fine = 1 - t * 0.55;
        field.size[cursor] = filament.oral
          ? (0.85 + random() * 0.7) * fine
          : (0.22 + random() * 0.16) * fine;
        field.gain[cursor] = filament.oral
          ? 0.42 + random() * 0.45
          : 0.22 + random() * 0.28;
        cursor += 1;
      }
    }
  });
  return field;
}

/** Static topology for whatever chains the creature actually has. */
export function planFilaments(
  filaments: readonly Filament[],
  random: () => number,
): FilamentPlan {
  const jitters = new Float32Array(filaments.length);
  const shades = new Float32Array(filaments.length);
  for (let i = 0; i < filaments.length; i++) {
    jitters[i] = random();
    shades[i] = random();
  }
  const threadDrafts: Draft[] = [];
  const oralDrafts: Draft[] = [];
  filaments.forEach((filament, index) => {
    const samples = filament.points.length;
    if (samples < 2) return;
    if (!filament.oral) {
      threadDrafts.push({
        filament: index,
        sample: 0,
        samples,
        lanes: THREAD_SIDES,
        kind: 0,
        sign: 0,
        loop: true,
        along: undefined,
      });
    } else {
      for (const kind of [2, 3]) {
        oralDrafts.push({
          filament: index,
          sample: 0,
          samples,
          lanes: RIBBON_LANES,
          kind,
          sign: 0,
          loop: false,
          along: undefined,
        });
      }
      for (let hair = 0; hair < TENDRILS_PER_ARM; hair++) {
        threadDrafts.push({
          filament: index,
          sample: 0,
          samples,
          lanes: TENDRIL_SIDES,
          kind: 0,
          sign: hair - (TENDRILS_PER_ARM - 1) / 2,
          loop: true,
          along: undefined,
        });
      }
    }
  });
  return {
    jitters,
    shades,
    threads: compileMesh(threadDrafts, shades),
    oral: compileMesh(oralDrafts, shades),
    motes: planMotes(filaments, jitters, shades, random),
  };
}

export function filamentBudget(plan: FilamentPlan): FilamentBudget {
  return {
    vertices:
      plan.threads.vertexCount + plan.oral.vertexCount + plan.motes.count,
    drawCalls:
      (plan.threads.vertexCount > 0 ? 1 : 0) +
      (plan.oral.vertexCount > 0 ? 1 : 0) +
      (plan.motes.count > 0 ? 1 : 0),
  };
}

function threadRadius(t: number, jitter: number): number {
  const taper = Math.max(0.12, (1 - t) ** 0.62);
  const swell = 1 + 0.08 * Math.sin(t * 3.1 + jitter * 4);
  return (0.0015 + jitter * 0.0007) * taper * swell;
}

type Frame = {
  tx: number;
  ty: number;
  tz: number;
  nx: number;
  ny: number;
  nz: number;
  bx: number;
  by: number;
  bz: number;
};

type Vec = { x: number; y: number; z: number };

function isFiniteVec(point: Vec | undefined): point is Vec {
  return (
    point !== undefined &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    Number.isFinite(point.z)
  );
}

export class JellyfishFilaments {
  readonly root = new THREE.Group();
  private readonly creature: Creature;
  private readonly plan: FilamentPlan;
  private readonly frames: Float32Array;
  private readonly frameOffset: number[];
  private readonly threadPositions: Float32Array;
  private readonly threadNormals: Float32Array;
  private readonly oralPositions: Float32Array;
  private readonly oralNormals: Float32Array;
  private readonly threadPositionAttr: THREE.BufferAttribute | undefined;
  private readonly threadNormalAttr: THREE.BufferAttribute | undefined;
  private readonly oralPositionAttr: THREE.BufferAttribute | undefined;
  private readonly oralNormalAttr: THREE.BufferAttribute | undefined;
  private readonly motePositions: Float32Array;
  private readonly moteGains: Float32Array;
  private readonly motePositionAttr: THREE.BufferAttribute | undefined;
  private readonly moteGainAttr: THREE.BufferAttribute | undefined;
  /** Reused by every sample. Ribbon orientation reads both, so they stay distinct. */
  private readonly scratchFrame: Frame = {
    tx: 0,
    ty: -1,
    tz: 0,
    nx: 1,
    ny: 0,
    nz: 0,
    bx: 0,
    by: 0,
    bz: 1,
  };
  private readonly scratchOriented: Frame = {
    tx: 0,
    ty: 0,
    tz: 0,
    nx: 1,
    ny: 0,
    nz: 0,
    bx: 0,
    by: 0,
    bz: 1,
  };
  private readonly scratchPoint: Vec = { x: 0, y: 0, z: 0 };

  constructor(
    creature: Creature,
    uniforms: FilamentUniforms,
    random: () => number,
  ) {
    this.creature = creature;
    this.plan = planFilaments(creature.filaments, random);
    let samples = 0;
    this.frameOffset = creature.filaments.map((filament) => {
      const offset = samples;
      samples += filament.points.length;
      return offset;
    });
    this.frames = new Float32Array(Math.max(1, samples) * 9);
    this.threadPositions = new Float32Array(this.plan.threads.vertexCount * 3);
    this.threadNormals = new Float32Array(this.plan.threads.vertexCount * 3);
    this.oralPositions = new Float32Array(this.plan.oral.vertexCount * 3);
    this.oralNormals = new Float32Array(this.plan.oral.vertexCount * 3);
    this.motePositions = new Float32Array(this.plan.motes.count * 3);
    this.moteGains = new Float32Array(this.plan.motes.gain);
    const lace = (
      mesh: MeshPlan,
      positions: Float32Array,
      normals: Float32Array,
    ) => {
      if (mesh.vertexCount === 0) return undefined;
      const geometry = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(positions, 3).setUsage(
        THREE.DynamicDrawUsage,
      );
      const normal = new THREE.BufferAttribute(normals, 3).setUsage(
        THREE.DynamicDrawUsage,
      );
      geometry.setAttribute('position', position);
      geometry.setAttribute('normal', normal);
      geometry.setAttribute('along', new THREE.BufferAttribute(mesh.along, 1));
      geometry.setAttribute(
        'strand',
        new THREE.BufferAttribute(mesh.strand, 1),
      );
      geometry.setAttribute('lane', new THREE.BufferAttribute(mesh.lane, 1));
      geometry.setAttribute('kind', new THREE.BufferAttribute(mesh.kind, 1));
      geometry.setAttribute('shade', new THREE.BufferAttribute(mesh.shade, 1));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      const material = new THREE.ShaderMaterial({
        vertexShader: filamentLaceVertex,
        fragmentShader: filamentLaceFragment,
        uniforms: {
          uTime: uniforms.uTime,
          uGlow: uniforms.uGlow,
          uPulseAge: uniforms.uPulseAge,
          uTint: uniforms.uTint,
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        premultipliedAlpha: true,
        side: THREE.DoubleSide,
      });
      material.forceSinglePass = true;
      const surface = new THREE.Mesh(geometry, material);
      surface.frustumCulled = false;
      this.root.add(surface);
      return { position, normal };
    };
    const threadAttrs = lace(
      this.plan.threads,
      this.threadPositions,
      this.threadNormals,
    );
    const oralAttrs = lace(
      this.plan.oral,
      this.oralPositions,
      this.oralNormals,
    );
    this.threadPositionAttr = threadAttrs?.position;
    this.threadNormalAttr = threadAttrs?.normal;
    this.oralPositionAttr = oralAttrs?.position;
    this.oralNormalAttr = oralAttrs?.normal;
    if (this.plan.motes.count > 0) {
      const geometry = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(
        this.motePositions,
        3,
      ).setUsage(THREE.DynamicDrawUsage);
      const gain = new THREE.BufferAttribute(this.moteGains, 1).setUsage(
        THREE.DynamicDrawUsage,
      );
      geometry.setAttribute('position', position);
      geometry.setAttribute('gain', gain);
      geometry.setAttribute(
        'along',
        new THREE.BufferAttribute(this.plan.motes.along, 1),
      );
      geometry.setAttribute(
        'shade',
        new THREE.BufferAttribute(this.plan.motes.shade, 1),
      );
      geometry.setAttribute(
        'oral',
        new THREE.BufferAttribute(this.plan.motes.oral, 1),
      );
      geometry.setAttribute(
        'size',
        new THREE.BufferAttribute(this.plan.motes.size, 1),
      );
      const material = new THREE.ShaderMaterial({
        vertexShader: filamentSpectralVertex,
        fragmentShader: filamentSpectralFragment,
        uniforms: {
          uGlow: uniforms.uGlow,
          uPulseAge: uniforms.uPulseAge,
          uTint: uniforms.uTint,
          uPixelRatio: uniforms.uPixelRatio,
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        premultipliedAlpha: true,
      });
      material.forceSinglePass = true;
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      this.root.add(points);
      this.motePositionAttr = position;
      this.moteGainAttr = gain;
    }
    this.update(creature.time);
  }

  update(time: number): void {
    this.rebuildFrames();
    this.fillMesh(
      this.plan.threads.spans,
      this.threadPositions,
      this.threadNormals,
      time,
    );
    this.fillMesh(
      this.plan.oral.spans,
      this.oralPositions,
      this.oralNormals,
      time,
    );
    const gainsChanged = this.fillMotes();
    if (this.threadPositionAttr) this.threadPositionAttr.needsUpdate = true;
    if (this.threadNormalAttr) this.threadNormalAttr.needsUpdate = true;
    if (this.oralPositionAttr) this.oralPositionAttr.needsUpdate = true;
    if (this.oralNormalAttr) this.oralNormalAttr.needsUpdate = true;
    if (this.motePositionAttr) this.motePositionAttr.needsUpdate = true;
    if (gainsChanged && this.moteGainAttr) this.moteGainAttr.needsUpdate = true;
  }

  private frame(filament: number, sample: number): Frame {
    const offset = ((this.frameOffset[filament] ?? 0) + sample) * 9;
    const frame = this.scratchFrame;
    frame.tx = this.frames[offset] ?? 0;
    frame.ty = this.frames[offset + 1] ?? -1;
    frame.tz = this.frames[offset + 2] ?? 0;
    frame.nx = this.frames[offset + 3] ?? 1;
    frame.ny = this.frames[offset + 4] ?? 0;
    frame.nz = this.frames[offset + 5] ?? 0;
    frame.bx = this.frames[offset + 6] ?? 0;
    frame.by = this.frames[offset + 7] ?? 0;
    frame.bz = this.frames[offset + 8] ?? 1;
    return frame;
  }

  private rebuildFrames(): void {
    for (let index = 0; index < this.creature.filaments.length; index++) {
      const points = this.creature.filaments[index]!.points;
      let nx = 0;
      let ny = 0;
      let nz = 1;
      const limit = Math.min(points.length, this.frameCapacity(index));
      for (let j = 0; j < limit; j++) {
        const before = points[Math.max(0, j - 1)];
        const after = points[Math.min(points.length - 1, j + 1)];
        let tx = (after?.x ?? 0) - (before?.x ?? 0);
        let ty = (after?.y ?? 0) - (before?.y ?? 0);
        let tz = (after?.z ?? 0) - (before?.z ?? 0);
        let length = Math.hypot(tx, ty, tz);
        if (
          !(
            length >= 1e-8 &&
            Number.isFinite(tx) &&
            Number.isFinite(ty) &&
            Number.isFinite(tz)
          )
        ) {
          tx = 0;
          ty = -1;
          tz = 0;
          length = 1;
        }
        tx /= length;
        ty /= length;
        tz /= length;
        if (j === 0 || !Number.isFinite(nx)) {
          const alt = Math.abs(tz) > 0.9;
          const rx = alt ? ty * 0 - tz * 1 : ty * 1 - tz * 0;
          const ry = alt ? tz * 1 - tx * 0 : tz * 0 - tx * 1;
          const rz = alt ? tx * 1 - ty * 0 : tx * 0 - ty * 0;
          const rl = Math.hypot(rx, ry, rz) || 1;
          nx = rx / rl;
          ny = ry / rl;
          nz = rz / rl;
        }
        const projected = nx * tx + ny * ty + nz * tz;
        nx -= tx * projected;
        ny -= ty * projected;
        nz -= tz * projected;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl;
        ny /= nl;
        nz /= nl;
        if (
          !Number.isFinite(nx) ||
          !Number.isFinite(ny) ||
          !Number.isFinite(nz)
        ) {
          nx = 1;
          ny = 0;
          nz = 0;
        }
        const bx = ty * nz - tz * ny;
        const by = tz * nx - tx * nz;
        const bz = tx * ny - ty * nx;
        const offset = ((this.frameOffset[index] ?? 0) + j) * 9;
        this.frames[offset] = tx;
        this.frames[offset + 1] = ty;
        this.frames[offset + 2] = tz;
        this.frames[offset + 3] = nx;
        this.frames[offset + 4] = ny;
        this.frames[offset + 5] = nz;
        this.frames[offset + 6] = Number.isFinite(bx) ? bx : 0;
        this.frames[offset + 7] = Number.isFinite(by) ? by : 0;
        this.frames[offset + 8] = Number.isFinite(bz) ? bz : 1;
      }
    }
  }

  private frameCapacity(index: number): number {
    const start = this.frameOffset[index] ?? 0;
    const next = this.frameOffset[index + 1] ?? this.frames.length / 9;
    return Math.max(0, next - start);
  }

  private fallback(points: readonly Vec[]): Vec {
    for (const point of points) if (isFiniteVec(point)) return point;
    return this.scratchPoint;
  }

  private place(
    positions: Float32Array,
    normals: Float32Array,
    vertex: number,
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
  ): void {
    positions[vertex * 3] = x;
    positions[vertex * 3 + 1] = y;
    positions[vertex * 3 + 2] = z;
    normals[vertex * 3] = nx;
    normals[vertex * 3 + 1] = ny;
    normals[vertex * 3 + 2] = nz;
  }

  private fillMesh(
    spans: readonly FilamentSpan[],
    positions: Float32Array,
    normals: Float32Array,
    time: number,
  ): void {
    for (const span of spans) {
      const filament = this.creature.filaments[span.filament];
      if (!filament) continue;
      const jitter = this.plan.jitters[span.filament] ?? 0;
      if (span.kind <= 1)
        this.fillThread(span, filament, jitter, positions, normals);
      else this.fillRibbon(span, filament, jitter, time, positions, normals);
    }
  }

  private fillThread(
    span: FilamentSpan,
    filament: Filament,
    jitter: number,
    positions: Float32Array,
    normals: Float32Array,
  ): void {
    const home = this.fallback(filament.points);
    const hair = filament.oral;
    for (let j = 0; j < span.samples; j++) {
      const sample = Math.min(j, Math.max(0, filament.points.length - 1));
      const point = filament.points[sample];
      const frame = this.frame(
        span.filament,
        Math.min(sample, this.frameCapacity(span.filament) - 1),
      );
      const t = span.samples === 1 ? 0 : j / (span.samples - 1);
      const radius = threadRadius(t, jitter) * (hair ? 0.42 : 1);
      const drift = hair ? t * t * span.sign * 0.055 : 0;
      const finite = isFiniteVec(point);
      const cx = (finite ? point.x : home.x) + frame.bx * drift;
      const cy = (finite ? point.y : home.y) + frame.by * drift;
      const cz = (finite ? point.z : home.z) + frame.bz * drift;
      const phase = hair ? span.sign : jitter * 2;
      for (let s = 0; s < span.lanes; s++) {
        const theta = (s / span.lanes) * Math.PI * 2 + phase;
        const cosine = Math.cos(theta);
        const sine = Math.sin(theta);
        const ox = frame.nx * cosine + frame.bx * sine;
        const oy = frame.ny * cosine + frame.by * sine;
        const oz = frame.nz * cosine + frame.bz * sine;
        const vertex = span.vertexStart + j * span.lanes + s;
        this.place(
          positions,
          normals,
          vertex,
          cx + ox * radius,
          cy + oy * radius,
          cz + oz * radius,
          ox,
          oy,
          oz,
        );
      }
    }
  }

  private oriented(
    frame: Frame,
    t: number,
    jitter: number,
    time: number,
    sheer: boolean,
  ): Frame {
    const torsion =
      t * 2.4 +
      jitter * 4 +
      (sheer ? 0.8 : 0) +
      Math.sin(t * 2.6 + time * 0.28 + jitter * 3) * 0.45;
    const cosine = Math.cos(torsion);
    const sine = Math.sin(torsion);
    const oriented = this.scratchOriented;
    oriented.nx = frame.nx * cosine + frame.bx * sine;
    oriented.ny = frame.ny * cosine + frame.by * sine;
    oriented.nz = frame.nz * cosine + frame.bz * sine;
    oriented.bx = frame.bx * cosine - frame.nx * sine;
    oriented.by = frame.by * cosine - frame.ny * sine;
    oriented.bz = frame.bz * cosine - frame.nz * sine;
    return oriented;
  }

  private fillRibbon(
    span: FilamentSpan,
    filament: Filament,
    jitter: number,
    time: number,
    positions: Float32Array,
    normals: Float32Array,
  ): void {
    const sheer = span.kind === 3;
    const shade = this.plan.shades[span.filament] ?? 0;
    const home = this.fallback(filament.points);
    for (let j = 0; j < span.samples; j++) {
      const sample = Math.min(j, Math.max(0, filament.points.length - 1));
      const point = filament.points[sample];
      const finite = isFiniteVec(point);
      const px = finite ? point.x : home.x;
      const py = finite ? point.y : home.y;
      const pz = finite ? point.z : home.z;
      const frame = this.frame(
        span.filament,
        Math.min(sample, Math.max(0, this.frameCapacity(span.filament) - 1)),
      );
      const t = span.samples === 1 ? 0 : j / (span.samples - 1);
      const oriented = this.oriented(frame, t, jitter, time, sheer);
      const width = ribbonWidth(t, jitter) * (sheer ? 1.32 : 1);
      for (let s = 0; s < span.lanes; s++) {
        const u = span.lanes === 1 ? 0 : (s / (span.lanes - 1)) * 2 - 1;
        const side = ribbonSide(sheer ? -u : u, shade);
        const flow =
          Math.sin(t * 2.15 + time * 0.3 + jitter * 6.2) * t * t * 0.04 * u;
        const across = u * width * side + (sheer ? flow * 0.35 : flow);
        const lift = sheer
          ? Math.sin(t * 1.6 + time * 0.36 + jitter) * 0.008
          : 0;
        const vertex = span.vertexStart + j * span.lanes + s;
        const center = !sheer && Math.abs(u) < 1e-6;
        this.place(
          positions,
          normals,
          vertex,
          center ? px : px + oriented.bx * across + oriented.nx * lift,
          center ? py : py + oriented.by * across + oriented.ny * lift,
          center ? pz : pz + oriented.bz * across + oriented.nz * lift,
          oriented.nx,
          oriented.ny,
          oriented.nz,
        );
      }
    }
  }

  private fillMotes(): boolean {
    let changed = false;
    const motes = this.plan.motes;
    const filaments = this.creature.filaments;
    for (let i = 0; i < motes.count; i++) {
      const index = motes.filament[i] ?? 0;
      const filament = filaments[index];
      const sample = motes.sample[i] ?? 0;
      const next = sample + 1;
      const from = filament?.points[sample];
      const to = filament?.points[next];
      const live =
        filament !== undefined &&
        next < filament.points.length &&
        sample < this.frameCapacity(index) &&
        isFiniteVec(from) &&
        isFiniteVec(to);
      const gain = live ? (motes.gain[i] ?? 0) : 0;
      if (this.moteGains[i] !== gain) {
        this.moteGains[i] = gain;
        changed = true;
      }
      if (!live) {
        const home = filament
          ? this.fallback(filament.points)
          : this.scratchPoint;
        this.motePositions[i * 3] = home.x;
        this.motePositions[i * 3 + 1] = home.y;
        this.motePositions[i * 3 + 2] = home.z;
        continue;
      }
      const mix = motes.mix[i] ?? 0;
      const frame = this.frame(index, sample);
      const nx = frame.nx;
      const ny = frame.ny;
      const nz = frame.nz;
      const bx = frame.bx;
      const by = frame.by;
      const bz = frame.bz;
      const lateral = motes.bx[i] ?? 0;
      const normal = motes.nx[i] ?? 0;
      const x = from.x + (to.x - from.x) * mix;
      const y = from.y + (to.y - from.y) * mix;
      const z = from.z + (to.z - from.z) * mix;
      this.motePositions[i * 3] = x + nx * normal + bx * lateral;
      this.motePositions[i * 3 + 1] = y + ny * normal + by * lateral;
      this.motePositions[i * 3 + 2] = z + nz * normal + bz * lateral;
    }
    return changed;
  }
}

import * as THREE from 'three';
import type { Creature, Filament } from '../simulation/creature';
import {
  filamentLaceFragment,
  filamentLaceVertex,
  filamentPearlFragment,
  filamentPearlVertex,
} from './jellyfish-filament-shader';

const THREAD_SIDES = 5;
const RIBBON_LANES = 11;
const FRILL_STEPS = 7;
const FRILL_LANES = 4;

export interface FilamentUniforms {
  uTime: { value: number };
  uGlow: { value: number };
  uPulseAge: { value: number };
  uTint: { value: THREE.Color };
  uPixelRatio: { value: number };
}

export interface FilamentSpan {
  filament: number;
  /** Chain sample a frill grows from. Full chains use 0. */
  sample: number;
  samples: number;
  lanes: number;
  vertexStart: number;
  /** 0 thread, 1 veil, 2 ribbon, 3 sheer, 4 frill. */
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

export interface FilamentPlan {
  jitters: Float32Array;
  shades: Float32Array;
  threads: MeshPlan;
  oral: MeshPlan;
  beads: {
    filament: number;
    sample: number;
    along: number;
    shade: number;
    oral: number;
    nx: number;
    bx: number;
  }[];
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
  type Draft = Omit<FilamentSpan, 'vertexStart'> & {
    loop: boolean;
    along: number | undefined;
  };
  const threadDrafts: Draft[] = [];
  const oralDrafts: Draft[] = [];
  const beads: FilamentPlan['beads'] = [];
  filaments.forEach((filament, index) => {
    const samples = filament.points.length;
    if (samples < 2) return;
    if (!filament.oral) {
      for (const kind of [0, 1]) {
        threadDrafts.push({
          filament: index,
          sample: 0,
          samples,
          lanes: THREAD_SIDES,
          kind,
          sign: 0,
          loop: true,
          along: undefined,
        });
      }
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
      for (let j = 6; j < samples - 8; j += 2) {
        for (const sign of [-1, 1]) {
          if (random() > 0.55) continue;
          oralDrafts.push({
            filament: index,
            sample: j,
            samples: FRILL_STEPS,
            lanes: FRILL_LANES,
            kind: 4,
            sign,
            loop: false,
            along: j / (samples - 1),
          });
        }
      }
    }
    for (let j = 2; j < samples - 2; j++) {
      const gate = filament.oral ? 0.28 : 0.14;
      if (random() > gate) continue;
      beads.push({
        filament: index,
        sample: j,
        along: j / (samples - 1),
        shade: shades[index] ?? 0,
        oral: filament.oral ? 1 : 0,
        nx: (random() * 2 - 1) * (filament.oral ? 0.02 : 0.008),
        bx: (random() * 2 - 1) * (filament.oral ? 0.045 : 0.012),
      });
    }
  });
  const compile = (drafts: Draft[]): MeshPlan => {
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
  };
  return {
    jitters,
    shades,
    threads: compile(threadDrafts),
    oral: compile(oralDrafts),
    beads,
  };
}

export function filamentBudget(plan: FilamentPlan): FilamentBudget {
  return {
    vertices:
      plan.threads.vertexCount + plan.oral.vertexCount + plan.beads.length,
    drawCalls: 2 + (plan.beads.length > 0 ? 1 : 0),
  };
}

function ribbonWidth(t: number, jitter: number): number {
  const belly = Math.sin(Math.PI * t) ** 0.72;
  const lace =
    1 +
    0.2 * Math.sin(t * 19 + jitter * 6.2) +
    0.08 * Math.sin(t * 47 + jitter);
  return 0.2 * belly * lace * (0.35 + 0.65 * (1 - t) ** 0.4);
}

function threadRadius(t: number, jitter: number, veil: boolean): number {
  const taper = Math.max(0.1, (1 - t) ** 0.58);
  const swell = 1 + 0.12 * Math.sin(t * 9 + jitter * 4);
  return (0.0038 + jitter * 0.0024) * taper * swell * (veil ? 2.15 : 1);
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
  private readonly pearlPositions: Float32Array;
  private readonly pearlAttr: THREE.BufferAttribute | undefined;
  /** Reused by every sample. Frills read both at once, so they stay distinct. */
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
    this.pearlPositions = new Float32Array(this.plan.beads.length * 3);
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
        premultipliedAlpha: true,
        depthWrite: false,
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
    if (this.plan.beads.length > 0) {
      const geometry = new THREE.BufferGeometry();
      const position = new THREE.BufferAttribute(
        this.pearlPositions,
        3,
      ).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('position', position);
      geometry.setAttribute(
        'along',
        new THREE.BufferAttribute(
          Float32Array.from(this.plan.beads.map((bead) => bead.along)),
          1,
        ),
      );
      geometry.setAttribute(
        'shade',
        new THREE.BufferAttribute(
          Float32Array.from(this.plan.beads.map((bead) => bead.shade)),
          1,
        ),
      );
      geometry.setAttribute(
        'oral',
        new THREE.BufferAttribute(
          Float32Array.from(this.plan.beads.map((bead) => bead.oral)),
          1,
        ),
      );
      const material = new THREE.ShaderMaterial({
        vertexShader: filamentPearlVertex,
        fragmentShader: filamentPearlFragment,
        uniforms: {
          uGlow: uniforms.uGlow,
          uPulseAge: uniforms.uPulseAge,
          uTint: uniforms.uTint,
          uPixelRatio: uniforms.uPixelRatio,
        },
        transparent: true,
        depthWrite: false,
      });
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      this.root.add(points);
      this.pearlAttr = position;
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
    const filaments = this.creature.filaments;
    for (let i = 0; i < this.plan.beads.length; i++) {
      const bead = this.plan.beads[i]!;
      const point = filaments[bead.filament]!.points[bead.sample];
      if (!point) continue;
      const frame = this.frame(bead.filament, bead.sample);
      this.pearlPositions[i * 3] =
        point.x + frame.nx * bead.nx + frame.bx * bead.bx;
      this.pearlPositions[i * 3 + 1] =
        point.y + frame.ny * bead.nx + frame.by * bead.bx;
      this.pearlPositions[i * 3 + 2] =
        point.z + frame.nz * bead.nx + frame.bz * bead.bx;
    }
    if (this.threadPositionAttr) this.threadPositionAttr.needsUpdate = true;
    if (this.threadNormalAttr) this.threadNormalAttr.needsUpdate = true;
    if (this.oralPositionAttr) this.oralPositionAttr.needsUpdate = true;
    if (this.oralNormalAttr) this.oralNormalAttr.needsUpdate = true;
    if (this.pearlAttr) this.pearlAttr.needsUpdate = true;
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
      for (let j = 0; j < points.length; j++) {
        const before = points[Math.max(0, j - 1)]!;
        const after = points[Math.min(points.length - 1, j + 1)]!;
        let tx = after.x - before.x;
        let ty = after.y - before.y;
        let tz = after.z - before.z;
        let length = Math.hypot(tx, ty, tz);
        if (length < 1e-8) {
          tx = 0;
          ty = -1;
          tz = 0;
          length = 1;
        }
        tx /= length;
        ty /= length;
        tz /= length;
        if (j === 0) {
          const ax = ty * 1 - tz * 0;
          const ay = tz * 0 - tx * 1;
          const az = tx * 0 - ty * 0;
          const alt = Math.abs(tz) > 0.9;
          const rx = alt ? ty * 0 - tz * 1 : ax;
          const ry = alt ? tz * 1 - tx * 0 : ay;
          const rz = alt ? tx * 1 - ty * 0 : az;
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
        this.frames[offset + 6] = bx;
        this.frames[offset + 7] = by;
        this.frames[offset + 8] = bz;
      }
    }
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
      else if (span.kind === 4)
        this.fillFrill(span, filament, jitter, time, positions, normals);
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
    const veil = span.kind === 1;
    for (let j = 0; j < span.samples; j++) {
      const point = filament.points[Math.min(j, filament.points.length - 1)]!;
      const frame = this.frame(
        span.filament,
        Math.min(j, filament.points.length - 1),
      );
      const t = span.samples === 1 ? 0 : j / (span.samples - 1);
      const radius = threadRadius(t, jitter, veil);
      const phase = veil ? 0.45 : jitter * 2;
      for (let s = 0; s < span.lanes; s++) {
        const theta = (s / span.lanes) * Math.PI * 2 + phase;
        const cosine = Math.cos(theta);
        const sine = Math.sin(theta);
        const ox = frame.nx * cosine + frame.bx * sine;
        const oy = frame.ny * cosine + frame.by * sine;
        const oz = frame.nz * cosine + frame.bz * sine;
        const vertex = span.vertexStart + j * span.lanes + s;
        positions[vertex * 3] = point.x + ox * radius;
        positions[vertex * 3 + 1] = point.y + oy * radius;
        positions[vertex * 3 + 2] = point.z + oz * radius;
        normals[vertex * 3] = ox;
        normals[vertex * 3 + 1] = oy;
        normals[vertex * 3 + 2] = oz;
      }
    }
  }

  private oriented(
    frame: Frame,
    t: number,
    jitter: number,
    time: number,
    sheer: boolean,
  ): {
    nx: number;
    ny: number;
    nz: number;
    bx: number;
    by: number;
    bz: number;
  } {
    const torsion =
      t * 5.2 +
      jitter * 4 +
      (sheer ? 0.7 : 0) +
      Math.sin(t * 6 + time * 0.45 + jitter * 3) * 0.35;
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
    for (let j = 0; j < span.samples; j++) {
      const point = filament.points[Math.min(j, filament.points.length - 1)]!;
      const sample = Math.min(j, filament.points.length - 1);
      const frame = this.frame(span.filament, sample);
      const t = span.samples === 1 ? 0 : j / (span.samples - 1);
      const oriented = this.oriented(frame, t, jitter, time, sheer);
      const width = ribbonWidth(t, jitter) * (sheer ? 0.72 : 1);
      for (let s = 0; s < span.lanes; s++) {
        const u = span.lanes === 1 ? 0 : (s / (span.lanes - 1)) * 2 - 1;
        const scallop = 1 + 0.26 * Math.cos(u * Math.PI * 3 + t * 8);
        const across = u * width * scallop;
        const ruffle =
          Math.sin(t * 11 + u * 5 + time * 0.6 + jitter * 4) *
          0.022 *
          Math.sin(Math.PI * t) *
          u *
          u;
        const lift = sheer ? 0.012 * Math.sin(t * 8 + time * 0.5 + jitter) : 0;
        const vertex = span.vertexStart + j * span.lanes + s;
        const center = !sheer && Math.abs(u) < 1e-6;
        positions[vertex * 3] = center
          ? point.x
          : point.x + oriented.bx * across + oriented.nx * (ruffle + lift);
        positions[vertex * 3 + 1] = center
          ? point.y
          : point.y + oriented.by * across + oriented.ny * (ruffle + lift);
        positions[vertex * 3 + 2] = center
          ? point.z
          : point.z + oriented.bz * across + oriented.nz * (ruffle + lift);
        const slope = Math.cos(u * Math.PI * 3) * 0.35;
        const nx = oriented.nx + oriented.bx * slope * u;
        const ny = oriented.ny + oriented.by * slope * u;
        const nz = oriented.nz + oriented.bz * slope * u;
        const nl = Math.hypot(nx, ny, nz) || 1;
        normals[vertex * 3] = nx / nl;
        normals[vertex * 3 + 1] = ny / nl;
        normals[vertex * 3 + 2] = nz / nl;
      }
    }
  }

  private fillFrill(
    span: FilamentSpan,
    filament: Filament,
    jitter: number,
    time: number,
    positions: Float32Array,
    normals: Float32Array,
  ): void {
    const sample = Math.min(span.sample, filament.points.length - 1);
    const point = filament.points[sample]!;
    const frame = this.frame(span.filament, sample);
    const t =
      filament.points.length === 1 ? 0 : sample / (filament.points.length - 1);
    const oriented = this.oriented(frame, t, jitter, time, false);
    const width = ribbonWidth(t, jitter);
    const edge = 1 + 0.26 * Math.cos(span.sign * Math.PI * 3 + t * 8);
    for (let j = 0; j < span.samples; j++) {
      const step = span.samples === 1 ? 0 : j / (span.samples - 1);
      const flutter = 1 + 0.25 * Math.sin(time * 0.8 + jitter * 5 + t * 6);
      const reach = step * 0.16 * flutter;
      const drape = step * step * 0.09;
      const ax =
        point.x +
        oriented.bx * span.sign * width * edge +
        oriented.bx * span.sign * reach;
      const ay =
        point.y +
        oriented.by * span.sign * width * edge +
        oriented.by * span.sign * reach -
        drape;
      const az =
        point.z +
        oriented.bz * span.sign * width * edge +
        oriented.bz * span.sign * reach;
      const fringe = Math.sin(Math.PI * step) * 0.02;
      for (let s = 0; s < span.lanes; s++) {
        const u = span.lanes === 1 ? 0 : (s / (span.lanes - 1)) * 2 - 1;
        const vertex = span.vertexStart + j * span.lanes + s;
        positions[vertex * 3] =
          ax + oriented.nx * u * fringe + frame.tx * step * 0.03;
        positions[vertex * 3 + 1] =
          ay + oriented.ny * u * fringe + frame.ty * step * 0.03;
        positions[vertex * 3 + 2] =
          az + oriented.nz * u * fringe + frame.tz * step * 0.03;
        normals[vertex * 3] = oriented.nx;
        normals[vertex * 3 + 1] = oriented.ny;
        normals[vertex * 3 + 2] = oriented.nz;
      }
    }
  }
}

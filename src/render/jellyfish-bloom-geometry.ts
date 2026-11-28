import { seededRandom, vec, type Vec3 } from '../simulation/math';
import {
  RIM_T,
  exumbrella,
  gonadPath,
  mesoglea,
  skirtPoint,
  surfaceNormal,
  type BellShape,
} from './jellyfish-bell-geometry';

/**
 * Pure, Three.js-free point cloud for the SPECTRAL BLOOM bell.
 *
 * Every point is sampled from the same creature-local surfaces as the bell
 * meshes (exumbrella, mesoglea, subumbrella, skirt and gonads), so the cloud
 * shares their coordinates and the owner's root scale. Density is deliberately
 * nonuniform: a strong margin, lobe and scallop modulation, soft seeded
 * patches and the radial canal tree as a faint particulate skeleton. The
 * shaders animate everything from shared time and pulse uniforms.
 */

/** Layer ids carried in `aBloom.z`; the shaders branch on them. */
export const BLOOM_LAYER = {
  shell: 0,
  volume: 1,
  canals: 2,
  rim: 3,
  skirt: 4,
  dissolve: 5,
  gonads: 6,
} as const;

/** Fixed point budget per layer; the total is the whole cloud. */
export const BLOOM_BUDGET = {
  shell: 6600,
  volume: 4000,
  canals: 2400,
  rim: 2600,
  skirt: 2000,
  dissolve: 1400,
  gonads: 1000,
} as const;

export const BLOOM_COUNT = Object.values(BLOOM_BUDGET).reduce(
  (a, b) => a + b,
  0,
);

export interface BloomCloud {
  /** Creature-local rest positions (dissolve points: their release origin). */
  positions: Float32Array;
  /** Outward surface normal; dissolve points store their drift direction. */
  normals: Float32Array;
  /** (angle / TAU, bell coordinate t or skirt s, layer id, seeded 0..1). */
  bloom: Float32Array;
  count: number;
}

const TAU = Math.PI * 2;
const bellCenter = (): Vec3 => vec(0, 0.1, 0);
const axisCenter = (p: Vec3): Vec3 => vec(0, p.y, 0);
const smooth = (e0: number, e1: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
};

/** Skirt lappet outline, identical to the skirt fragment's cut. */
export function skirtEdge(angle: number): number {
  const scallop = 0.7 + 0.3 * Math.pow(0.5 + 0.5 * Math.cos(16 * angle), 0.7);
  const notch = Math.pow(0.5 + 0.5 * Math.cos(8 * angle), 60);
  return scallop - 0.45 * notch;
}

/**
 * Seeded, smooth density field over the bell: low-frequency patches give
 * the cloud clustered, organic density without per-point glitter.
 */
function patchField(random: () => number): (a: number, t: number) => number {
  const terms = Array.from({ length: 4 }, (_, i) => ({
    m: 2 + i * 2 + Math.floor(random() * 3),
    f: 5 + random() * 9,
    p: random() * TAU,
    q: random() * TAU,
  }));
  return (a, t) => {
    let sum = 0;
    for (const { m, f, p, q } of terms)
      sum +=
        Math.sin(m * a + p + 1.3 * Math.sin(t * f + q)) *
        Math.cos(t * f * 0.7 + q);
    return 0.5 + 0.5 * Math.tanh(sum * 0.9);
  };
}

/**
 * Canal-tree angle for a branch at bell coordinate t, mirroring the lining
 * shader: eight primaries bifurcating to 16, 32 and 64 toward the margin.
 */
export function canalAngle(t: number, branch: number): number {
  const level = t < 0.46 ? 8 : t < 0.645 ? 16 : t < 0.82 ? 32 : 64;
  const w = TAU / 8,
    b = Math.floor(branch * level) % level;
  const center = ((b + 0.5) / level) * TAU - w * 0.5;
  const warp =
    (0.028 * Math.sin(t * 13 + center * 3) +
      0.018 * Math.sin(t * 21 - center * 5)) *
    smooth(0.1, 0.4, t);
  return center - warp;
}

interface Writer {
  push(p: Vec3, n: Vec3, angle: number, coord: number, layer: number): void;
  readonly written: number;
}

/** Point on the bell between the lens (depth 0) and the lining (depth 1). */
function bellSample(
  angle: number,
  t: number,
  depth: number,
  shape: BellShape,
): { p: Vec3; n: Vec3 } {
  const outer = (a: number, v: number) => exumbrella(a, v, shape);
  const n = surfaceNormal(outer, angle, t, bellCenter),
    p = outer(angle, t),
    d = mesoglea(t) * depth;
  return { p: vec(p.x - n.x * d, p.y - n.y * d, p.z - n.z * d), n };
}

/**
 * Area-weighted bell coordinate in [t0, t1] by bounded rejection against
 * `weight(t)` (in 0..1) times the ring radius.
 */
function sampleT(
  random: () => number,
  t0: number,
  t1: number,
  weight: (t: number) => number,
): number {
  let t = t0;
  for (let attempt = 0; attempt < 48; attempt++) {
    t = t0 + (t1 - t0) * random();
    if (random() < Math.sin(1.77 * t) * weight(t)) return t;
  }
  return t;
}

/** Builds the whole cloud. Deterministic for `seed` and `shape`. */
export function buildBloomCloud(seed: number, shape: BellShape): BloomCloud {
  const random = seededRandom(Math.floor(seed * 1_000_003) ^ 0x5bd1e995);
  const patches = patchField(random);
  const count = BLOOM_COUNT,
    positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    bloom = new Float32Array(count * 4);
  let written = 0;
  const writer: Writer = {
    push(p, n, angle, coord, layer) {
      if (written >= count) return;
      const u = (((angle / TAU) % 1) + 1) % 1;
      positions.set([p.x, p.y, p.z], written * 3);
      normals.set([n.x, n.y, n.z], written * 3);
      bloom.set([u, coord, layer, random()], written * 4);
      written++;
    },
    get written() {
      return written;
    },
  };
  // Angular density: eight lobes, sixteen marginal scallops, seeded patches.
  const lobed = (a: number, t: number): number => {
    const k = t / RIM_T,
      lobe = 0.5 + 0.5 * Math.cos(8 * (a + shape.lobePhase)),
      scallop = 0.5 + 0.5 * Math.cos(16 * a);
    return (
      (0.3 + 0.7 * patches(a, t)) *
      (0.72 + 0.28 * lobe * Math.sin(Math.PI * k) + 0.25 * scallop * k ** 6)
    );
  };
  // Accept an angle against the angular density at t.
  const sampleAngle = (t: number): number => {
    let a = 0;
    for (let attempt = 0; attempt < 24; attempt++) {
      a = random() * TAU;
      if (random() * 1.3 < lobed(a, t)) return a;
    }
    return a;
  };

  // Exumbrella shell: denser toward the circumference for a strong silhouette.
  for (let i = 0; i < BLOOM_BUDGET.shell; i++) {
    const t = sampleT(
      random,
      0,
      RIM_T,
      (v) => 0.38 + 0.62 * (v / RIM_T) ** 2.2,
    );
    const a = sampleAngle(t),
      { p, n } = bellSample(a, t, random() ** 3 * 0.22, shape);
    writer.push(p, n, a, t, BLOOM_LAYER.shell);
  }
  // Mesoglea volume: sparse depth inside the jelly, thick under the crown.
  for (let i = 0; i < BLOOM_BUDGET.volume; i++) {
    const t = sampleT(random, 0, 0.95, (v) => 0.5 + 0.5 * (1 - v));
    const a = sampleAngle(t),
      { p, n } = bellSample(a, t, 0.18 + random() * 0.74, shape);
    writer.push(p, n, a, t, BLOOM_LAYER.volume);
  }
  // Canal skeleton on the lining: the old anatomy, now as soft particulate.
  for (let i = 0; i < BLOOM_BUDGET.canals; i++) {
    const t = sampleT(random, 0.1, 0.97, () => 1);
    const jitter = (random() + random() + random() - 1.5) * 0.012;
    const a =
        canalAngle(t, random()) + jitter / Math.max(0.1, Math.sin(1.77 * t)),
      { p, n } = bellSample(a, t, 0.9 + random() * 0.1, shape);
    writer.push(p, n, a, t, BLOOM_LAYER.canals);
  }
  // Rim band: the brightest circumference, lightly scalloped.
  for (let i = 0; i < BLOOM_BUDGET.rim; i++) {
    const t = RIM_T - 0.13 * random() ** 1.8;
    const a = sampleAngle(t),
      { p, n } = bellSample(a, t, random() * random(), shape);
    writer.push(p, n, a, t, BLOOM_LAYER.rim);
  }
  // Skirt: thinning toward the lappet edge, so the margin dissolves.
  const skirt = (a: number, v: number) => skirtPoint(a, v, shape);
  for (let i = 0; i < BLOOM_BUDGET.skirt; i++) {
    const a = sampleAngle(RIM_T),
      edge = skirtEdge(a),
      s = edge * (1 - Math.sqrt(random()) * 0.999) ** 0.6;
    const p = skirt(a, s),
      n = surfaceNormal(skirt, a, s, axisCenter);
    writer.push(p, n, a, s, BLOOM_LAYER.skirt);
  }
  // Dissolve: specks released from the margin, drifting outward and down.
  for (let i = 0; i < BLOOM_BUDGET.dissolve; i++) {
    const a = sampleAngle(RIM_T),
      s = skirtEdge(a) * (0.35 + 0.65 * random());
    const p = skirt(a, s),
      out = 0.35 + 0.5 * random(),
      d = vec(Math.cos(a) * out, -1, Math.sin(a) * out),
      l = Math.hypot(d.x, d.y, d.z);
    writer.push(p, vec(d.x / l, d.y / l, d.z / l), a, s, BLOOM_LAYER.dissolve);
  }
  // Gonads: four lilac horseshoe clouds glimpsed through the bell.
  const phases = [0, 1, 2, 3].map(() => random() * TAU);
  for (let i = 0; i < BLOOM_BUDGET.gonads; i++) {
    const g = i % 4,
      u = random(),
      c = gonadPath(g, u, phases[g]!, shape),
      r = 0.03 * Math.pow(Math.sin(Math.PI * u), 0.45) * Math.sqrt(random()),
      phi = random() * TAU,
      z = random() * 2 - 1,
      h = Math.sqrt(1 - z * z);
    const d = vec(h * Math.cos(phi), z, h * Math.sin(phi));
    writer.push(
      vec(c.x + d.x * r, c.y + d.y * r * 0.6, c.z + d.z * r),
      vec(0, -1, 0),
      Math.atan2(c.z, c.x),
      u,
      BLOOM_LAYER.gonads,
    );
  }
  return { positions, normals, bloom, count: writer.written };
}

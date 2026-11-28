import { seededRandom, vec, type Vec3 } from '../simulation/math';
import {
  EYE_RADII,
  MANTA,
  chord,
  discNormal,
  discPoint,
  eyeCenter,
  finSweep,
  leadingEdge,
  lobeSweep,
  spanFraction,
  sweepPoint,
  tailCenter,
  tailSweep,
  type MantaShape,
  type Sweep,
} from './manta-geometry';

/**
 * Pure, Three.js-free SPECTRAL BLOOM cloud for the manta, in the same
 * creature-local coordinates as its meshes. Every point is sampled from the
 * actual disc (dorsal and ventral skin, the thickness between them, the
 * rounded margin, fanned fin rays), the head (cephalic lobes, eyes, gill
 * slits, mouth), the dorsal fin and the whip tail. The vertex shader moves
 * points with exactly the mesh deformations: the disc height-field wing
 * wave (depends only on rest x, z) and the tail's along-dependent offset.
 */

/** Layer ids carried in `aCloud.x`; the shaders branch on them. */
export const CLOUD_LAYER = {
  dorsal: 0,
  ventral: 1,
  volume: 2,
  margin: 3,
  rays: 4,
  lobes: 5,
  eyes: 6,
  gills: 7,
  mouth: 8,
  fin: 9,
  tail: 10,
} as const;

/** Fixed point budget per layer. */
export const CLOUD_BUDGET = {
  dorsal: 9000,
  ventral: 5200,
  volume: 6000,
  margin: 5200,
  rays: 3000,
  lobes: 2200,
  eyes: 360,
  gills: 900,
  mouth: 400,
  fin: 340,
  tail: 3400,
} as const;

export const CLOUD_COUNT = Object.values(CLOUD_BUDGET).reduce(
  (a, b) => a + b,
  0,
);

/** Fin rays per wing in the particulate skeleton. */
export const RAYS_PER_WING = 18;

export interface SpectralCloud {
  /** Creature-local rest positions. */
  positions: Float32Array;
  /** Rest outward normals (limb light; bent by the wing wave in the shader). */
  normals: Float32Array;
  /**
   * (layer, a, b, seeded 0..1). Disc layers: a = sigma, b = chord xi.
   * Tail: a = along. Lobes/fin: a = along, b = angle / TAU.
   */
  cloud: Float32Array;
  count: number;
}

const TAU = Math.PI * 2;
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z);
  return l > 1e-9 ? vec(a.x / l, a.y / l, a.z / l) : vec(0, 1, 0);
};
const thetaOf = (xi: number, dorsal: boolean): number => {
  const t = Math.acos(1 - 2 * clamp01(xi));
  return dorsal ? t : TAU - t;
};

/** Seeded smooth density patches: organic clustering without glitter. */
function patchField(random: () => number): (s: number, xi: number) => number {
  const terms = Array.from({ length: 4 }, (_, i) => ({
    f: 3 + i * 2.5 + random() * 3,
    g: 2 + random() * 6,
    p: random() * TAU,
    q: random() * TAU,
  }));
  return (s, xi) => {
    let sum = 0;
    for (const { f, g, p, q } of terms)
      sum +=
        Math.sin(f * s + p + 1.2 * Math.sin(g * xi + q)) *
        Math.cos(g * xi * 0.8 + q);
    return 0.5 + 0.5 * Math.tanh(sum * 0.9);
  };
}

/** Disc thickness (dorsal minus ventral) at (sigma, xi). */
export function discThickness(
  sigma: number,
  xi: number,
  shape: MantaShape,
): number {
  return (
    discPoint(sigma, thetaOf(xi, true), shape).y -
    discPoint(sigma, thetaOf(xi, false), shape).y
  );
}

/** Builds the whole cloud. Deterministic for `seed` and `shape`. */
export function buildSpectralCloud(
  seed: number,
  shape: MantaShape,
): SpectralCloud {
  const random = seededRandom(Math.floor(seed * 1_000_003) ^ 0x2c1b3c6d);
  const patches = patchField(random);
  const count = CLOUD_COUNT,
    positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    cloud = new Float32Array(count * 4);
  let written = 0;
  const push = (p: Vec3, n: Vec3, layer: number, a: number, b: number) => {
    if (written >= count) return;
    positions.set([p.x, p.y, p.z], written * 3);
    normals.set([n.x, n.y, n.z], written * 3);
    cloud.set([layer, a, b, random()], written * 4);
    written++;
  };
  const c0 = chord(0);
  // Area-weighted disc coordinate with an extra acceptance weight (0..1).
  const sampleDisc = (weight: (s: number, xi: number) => number) => {
    let sigma = 0,
      xi = 0.5;
    for (let attempt = 0; attempt < 48; attempt++) {
      sigma = random() * 2 - 1;
      xi = 0.01 + random() * 0.98;
      const s = Math.abs(sigma);
      if (random() < (chord(s) / c0) * weight(s, xi)) break;
    }
    return { sigma, xi };
  };
  const onDisc = (sigma: number, xi: number, dorsal: boolean, inset = 0) => {
    const theta = thetaOf(xi, dorsal),
      p = discPoint(sigma, theta, shape),
      n = discNormal(sigma, theta, shape);
    return {
      p: vec(p.x - n.x * inset, p.y - n.y * inset, p.z - n.z * inset),
      n,
    };
  };

  // Dorsal skin: shoulders and body richer, soft patches across the wings.
  for (let i = 0; i < CLOUD_BUDGET.dorsal; i++) {
    const { sigma, xi } = sampleDisc(
      (s, x) =>
        ((0.45 + 0.55 * patches(s, x)) *
          (0.7 +
            0.3 * (1 - s) +
            0.25 * Math.exp(-(((s - 0.24) / 0.14) ** 2)))) /
        1.25,
    );
    const { p, n } = onDisc(sigma, xi, true, random() ** 2 * 0.006);
    push(p, n, CLOUD_LAYER.dorsal, sigma, xi);
  }
  // Ventral skin: a paler, quieter underside.
  for (let i = 0; i < CLOUD_BUDGET.ventral; i++) {
    const { sigma, xi } = sampleDisc((s, x) => 0.4 + 0.6 * patches(x, s));
    const { p, n } = onDisc(sigma, xi, false, random() ** 2 * 0.005);
    push(p, n, CLOUD_LAYER.ventral, sigma, xi);
  }
  // Volume: light suspended through the real thickness, deepest in the body.
  const thickest = discThickness(0, 0.4, shape);
  for (let i = 0; i < CLOUD_BUDGET.volume; i++) {
    const { sigma, xi } = sampleDisc(
      (s, x) => 0.08 + 0.92 * clamp01(discThickness(s, x, shape) / thickest),
    );
    const top = onDisc(sigma, xi, true),
      bottom = onDisc(sigma, xi, false),
      f = 0.12 + 0.76 * random();
    // Same (x, z) as its skin pair, so the height-field wave moves it rigidly.
    const p = vec(top.p.x, bottom.p.y + (top.p.y - bottom.p.y) * f, top.p.z);
    push(p, f > 0.5 ? top.n : bottom.n, CLOUD_LAYER.volume, sigma, xi);
  }
  // Margin: the rounded leading and trailing edges carry the silhouette.
  for (let i = 0; i < CLOUD_BUDGET.margin; i++) {
    const sigma = random() * 2 - 1,
      leading = random() < 0.58,
      spread = (random() * 2 - 1) * (leading ? 0.42 : 0.32);
    const theta = ((((leading ? 0 : Math.PI) + spread) % TAU) + TAU) % TAU;
    const p = discPoint(sigma, theta, shape),
      n = discNormal(sigma, theta, shape);
    push(p, n, CLOUD_LAYER.margin, sigma, (1 - Math.cos(theta)) / 2);
  }
  // Fin rays: a fan of faint radial streaks from the shoulders to the rim.
  for (let i = 0; i < CLOUD_BUDGET.rays; i++) {
    const side = i % 2 === 0 ? 1 : -1,
      ray = Math.floor(random() * RAYS_PER_WING),
      q = ray / (RAYS_PER_WING - 1),
      s = 0.14 + 0.83 * Math.sqrt(random()),
      fan = clamp01((s - 0.14) / 0.83) ** 0.8;
    const xi = clamp01(
      0.3 +
        0.4 * q +
        (0.05 + 0.9 * q - 0.3 - 0.4 * q) * fan +
        ((random() - 0.5) * 0.012) / Math.max(0.08, chord(s) / c0),
    );
    const { p, n } = onDisc(side * s, xi, true, 0.004);
    push(p, n, CLOUD_LAYER.rays, side * s, xi);
  }
  // Cephalic lobes: surface and a little interior light along each paddle.
  const sweepNormal = (sw: Sweep, u: number, p: Vec3) => {
    const c = sw.center(u);
    return norm(vec(p.x - c.x, p.y - c.y, p.z - c.z));
  };
  const lobes = [lobeSweep(1, shape), lobeSweep(-1, shape)];
  for (let i = 0; i < CLOUD_BUDGET.lobes; i++) {
    const sw = lobes[i % 2]!,
      u = 0.04 + 0.95 * Math.sqrt(random()),
      angle = random() * TAU,
      depth = random() < 0.7 ? 1 : Math.sqrt(random());
    const p = sweepPoint(sw, u, angle, depth);
    push(p, sweepNormal(sw, u, p), CLOUD_LAYER.lobes, u, angle / TAU);
  }
  // Eyes: small lilac clusters on the eye domes.
  for (let i = 0; i < CLOUD_BUDGET.eyes; i++) {
    const side = i % 2 === 0 ? 1 : -1,
      c = eyeCenter(side, shape),
      z = random() * 2 - 1,
      phi = random() * TAU,
      h = Math.sqrt(1 - z * z);
    const d = vec(h * Math.cos(phi), z, h * Math.sin(phi));
    const p = vec(
      c.x + d.x * EYE_RADII.x * 1.04,
      c.y + d.y * EYE_RADII.y * 1.04,
      c.z + d.z * EYE_RADII.z * 1.04,
    );
    const n = norm(
      vec(d.x / EYE_RADII.x, d.y / EYE_RADII.y, d.z / EYE_RADII.z),
    );
    push(p, n, CLOUD_LAYER.eyes, side, 0);
  }
  // Ventral gill slits: five curved rows each side, as on the old skin.
  const H = MANTA.halfSpan * shape.span;
  const ventralAt = (x: number, z: number, inset = -0.004) => {
    const s = spanFraction(x, H),
      xi = clamp01((leadingEdge(s) - z) / Math.max(1e-6, chord(s)));
    return { ...onDisc(x / H, xi, false, inset), xi };
  };
  for (let i = 0; i < CLOUD_BUDGET.gills; i++) {
    const side = i % 2 === 0 ? 1 : -1,
      k = Math.floor(random() * 5),
      ax = 0.2 + 0.24 * random(),
      z =
        0.86 -
        0.1 * k -
        0.05 * ((ax - 0.32) / 0.12) ** 2 +
        (random() - 0.5) * 0.008;
    const { p, n, xi } = ventralAt(side * ax, z);
    push(p, n, CLOUD_LAYER.gills, (side * ax) / H, xi);
  }
  // Mouth: a soft lip outlining the wide slot under the head.
  for (let i = 0; i < CLOUD_BUDGET.mouth; i++) {
    const t = random(),
      edge = random();
    let x: number, z: number;
    if (edge < 0.7) {
      x = (t * 2 - 1) * 0.25;
      z = edge < 0.35 ? 0.985 : 1.075;
    } else {
      x = (t < 0.5 ? -1 : 1) * 0.25;
      z = 0.985 + 0.09 * random();
    }
    const { p, n, xi } = ventralAt(x, z + (random() - 0.5) * 0.006);
    push(p, n, CLOUD_LAYER.mouth, x / H, xi);
  }
  // Dorsal fin.
  const fin = finSweep(shape);
  for (let i = 0; i < CLOUD_BUDGET.fin; i++) {
    const u = 0.05 + 0.9 * random(),
      angle = random() * TAU,
      p = sweepPoint(fin, u, angle, random() < 0.75 ? 1 : random());
    push(p, sweepNormal(fin, u, p), CLOUD_LAYER.fin, u, angle / TAU);
  }
  // Tail: densest at the root, a fine luminous whip toward the tip.
  const tail = tailSweep(shape);
  for (let i = 0; i < CLOUD_BUDGET.tail; i++) {
    const w = random() ** 1.35,
      angle = random() * TAU,
      depth = random() < 0.65 ? 1 : Math.sqrt(random());
    const p = sweepPoint(tail, w, angle, depth);
    push(p, sweepNormal(tail, w, p), CLOUD_LAYER.tail, w, angle / TAU);
  }
  return { positions, normals, cloud, count: written };
}

/** Tail root and tip for tests and bounds. */
export const tailEnds = (shape: MantaShape) => ({
  root: tailCenter(0, shape),
  tip: tailCenter(1, shape),
});

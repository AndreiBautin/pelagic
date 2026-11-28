import { bellPoint, vec, type Vec3 } from '../simulation/math';

/**
 * Pure, Three.js-free geometry for the hero bell, in creature-local space
 * (the renderer applies creature position and contraction scale).
 *
 * Two contracts with the simulation are exact:
 * - the exumbrella passes through `bellPoint(angle, RIM_T)`, where the
 *   marginal tentacle chains are anchored;
 * - the manubrium's four perradial corners end at the oral arm anchors,
 *   `(bellPoint(angle, 0.34).x, ORAL_Y, bellPoint(angle, 0.34).z)`.
 */
export const RIM_T = 0.98;
export const ORAL_T = 0.34;
export const ORAL_Y = 0.17;
const TAU = Math.PI * 2;

/** Asymmetry for one individual; zero keeps the bell perfectly radial. */
export interface BellShape {
  lobePhase: number;
}

/**
 * Organic outer umbrella: a slightly flattened crown and eight soft,
 * irregular lobes. Every deviation from `bellPoint` vanishes, with zero
 * slope, at the tentacle rim.
 */
export function exumbrella(
  angle: number,
  t: number,
  shape: BellShape = { lobePhase: 0 },
): Vec3 {
  const p = bellPoint(angle, t);
  if (t >= RIM_T) return p;
  const k = t / RIM_T,
    w = Math.sin(Math.PI * k),
    a = angle + shape.lobePhase;
  const lobes =
    1 +
    0.024 * Math.cos(8 * a + 0.35 * Math.sin(3 * a)) * Math.pow(w, 1.4) +
    0.008 * Math.cos(16 * a + 0.6) * Math.pow(w, 2);
  const crown = -0.1 * Math.pow(1 - k * k, 1.6);
  return vec(p.x * lobes, p.y + crown, p.z * lobes);
}

/** Mesoglea thickness: a thick jelly crown thinning to a fine margin. */
export const mesoglea = (t: number): number =>
  0.075 * Math.pow(Math.max(0, 1 - t / RIM_T), 1.1) + 0.012;

const sub = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
const cross = (a: Vec3, b: Vec3): Vec3 =>
  vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
const scale = (a: Vec3, s: number): Vec3 => vec(a.x * s, a.y * s, a.z * s);
const add = (a: Vec3, b: Vec3): Vec3 => vec(a.x + b.x, a.y + b.y, a.z + b.z);
const normalize = (a: Vec3, fallback: Vec3): Vec3 => {
  const l = length(a);
  return l < 1e-9 ? fallback : scale(a, 1 / l);
};

type Surface = (angle: number, v: number) => Vec3;

/** Outward unit normal of a surface of revolution by central differences. */
export function surfaceNormal(
  surface: Surface,
  angle: number,
  v: number,
  center: (p: Vec3) => Vec3,
): Vec3 {
  const e = 1e-4,
    p = surface(angle, v);
  const du = sub(surface(angle + e, v), surface(angle - e, v)),
    dv = sub(surface(angle, v + e), surface(angle, Math.max(0, v - e)));
  let n = normalize(cross(du, dv), vec(0, 1, 0));
  const out = sub(p, center(p));
  if (n.x * out.x + n.y * out.y + n.z * out.z < 0) n = scale(n, -1);
  return n;
}
const bellCenter = (): Vec3 => vec(0, 0.1, 0);
const axisCenter = (p: Vec3): Vec3 => vec(0, p.y, 0);

/** The subumbrella: the outer surface pushed inward by the mesoglea. */
export function subumbrella(angle: number, t: number, shape?: BellShape): Vec3 {
  const outer = (a: number, v: number) => exumbrella(a, v, shape);
  const n = surfaceNormal(outer, angle, t, bellCenter);
  return add(outer(angle, t), scale(n, -mesoglea(t)));
}

/**
 * Fluted marginal skirt hanging from just above the rim. Its 64 flutes have
 * nodes at the 64 tentacle angles, so the chains emerge between folds.
 */
export function skirtPoint(angle: number, s: number, shape?: BellShape): Vec3 {
  const p0 = exumbrella(angle, 0.962, shape),
    p1 = bellPoint(angle, 1);
  const tangent = normalize(sub(p1, p0), vec(0, -1, 0)),
    radial = vec(Math.cos(angle), 0, Math.sin(angle));
  const dir = normalize(
    add(add(scale(tangent, 0.55), vec(0, -0.6, 0)), scale(radial, -0.25)),
    vec(0, -1, 0),
  );
  const flute = 0.026 * Math.pow(s, 1.1) * Math.sin(64 * angle),
    curl = -0.05 * s * s;
  return add(add(p0, scale(dir, 0.21 * s)), scale(radial, flute + curl));
}

/** Reach of the manubrium corners: the oral arm anchors' radius. */
export const ORAL_REACH = Math.hypot(
  bellPoint(0, ORAL_T).x,
  bellPoint(0, ORAL_T).z,
);

/**
 * Four-cornered mouth column under the crown. Membranes arch between the
 * perradial corners, which descend exactly onto the oral arm anchors.
 */
export function manubriumPoint(angle: number, s: number): Vec3 {
  const square = Math.pow(Math.abs(Math.cos(2 * angle)), 2),
    corner = Math.pow(Math.abs(Math.cos(2 * angle)), 8);
  const base = (0.06 + 0.09 * s) * (1 + 0.18 * square),
    flare = (ORAL_REACH - 0.15 * 1.18) * Math.pow(s, 2.2) * corner,
    r = base + flare;
  const y =
    0.93 + (ORAL_Y - 0.93) * s + 0.13 * s * s * (1 - corner) * (1 - s * 0.2);
  return vec(Math.cos(angle) * r, y, Math.sin(angle) * r);
}

/** Point on the subumbrella above a planar (x, z), lowered by `depth`. */
export function underBell(
  x: number,
  z: number,
  depth: number,
  shape?: BellShape,
): Vec3 {
  const r = Math.min(0.95, Math.hypot(x, z)),
    angle = Math.atan2(z, x),
    t = Math.asin(r) / 1.77;
  const inner = (a: number, v: number) => subumbrella(a, v, shape);
  const n = surfaceNormal(inner, angle, t, bellCenter);
  return add(inner(angle, t), scale(n, -depth));
}

export interface Grid {
  positions: Float32Array;
  normals: Float32Array;
  /** (angle / TAU, v) per vertex. */
  coords: Float32Array;
  indices: Uint32Array;
}

/** Seamless grid over angle [0, TAU] x v [v0, v1] with outward normals. */
export function revolve(
  surface: Surface,
  radial: number,
  rows: number,
  v0: number,
  v1: number,
  center: 'bell' | 'axis',
): Grid {
  const count = (radial + 1) * (rows + 1),
    positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    coords = new Float32Array(count * 2),
    indices = new Uint32Array(radial * rows * 6);
  const centerOf = center === 'bell' ? bellCenter : axisCenter;
  let k = 0;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= radial; i++) {
      // The seam column reuses angle 0 exactly so both edges coincide.
      const u = i === radial ? 0 : i / radial,
        v = v0 + ((v1 - v0) * j) / rows,
        angle = u * TAU,
        index = j * (radial + 1) + i;
      const p = surface(angle, v),
        n = surfaceNormal(surface, angle, v, centerOf);
      positions.set([p.x, p.y, p.z], index * 3);
      normals.set([n.x, n.y, n.z], index * 3);
      coords.set([i / radial, v], index * 2);
      if (i < radial && j < rows) {
        const a = index,
          b = index + radial + 1;
        indices.set([a, b, a + 1, b, b + 1, a + 1], k);
        k += 6;
      }
    }
  return { positions, normals, coords, indices };
}

export interface OrganMesh {
  positions: number[];
  normals: number[];
  /** Part id: 0 gonad, 1 manubrium, 2 marginal sense organ. */
  part: number[];
  /** Position along the organ, 0..1. */
  along: number[];
  /** Angle around the organ cross-section or column, radians. */
  around: number[];
  indices: number[];
}

/** Centreline of interradial gonad `g` (0..3) at `u` in [0, 1]. */
export function gonadPath(
  g: number,
  u: number,
  phase: number,
  shape?: BellShape,
): Vec3 {
  const lobe = Math.PI / 4 + (g * Math.PI) / 2,
    cx = Math.cos(lobe) * 0.3,
    cz = Math.sin(lobe) * 0.3;
  const phi = lobe + (u - 0.5) * 1.56 * Math.PI,
    wobble = 1 + 0.06 * Math.sin(u * 9 + phase);
  return underBell(
    cx + Math.cos(phi) * 0.15 * wobble,
    cz + Math.sin(phi) * 0.15 * wobble,
    0.035,
    shape,
  );
}

/**
 * Four interradial horseshoe gonads lying under the crown, open toward the
 * centre, with ruffled pleated cross-sections.
 */
export function addGonads(
  mesh: OrganMesh,
  phases: readonly number[],
  shape?: BellShape,
): void {
  const segments = 120,
    sides = 18;
  for (let g = 0; g < 4; g++) {
    const phase = phases[g] ?? 0;
    const path = (u: number): Vec3 => gonadPath(g, u, phase, shape);
    const start = mesh.positions.length / 3;
    for (let j = 0; j <= segments; j++) {
      const u = j / segments,
        p = path(u),
        tangent = normalize(
          sub(path(Math.min(1, u + 0.004)), path(Math.max(0, u - 0.004))),
          vec(1, 0, 0),
        );
      const side = normalize(cross(tangent, vec(0, 1, 0)), vec(1, 0, 0)),
        up = normalize(cross(side, tangent), vec(0, 1, 0));
      const taper = Math.pow(Math.sin(Math.PI * u), 0.45);
      for (let s = 0; s <= sides; s++) {
        const psi = (s / sides) * TAU,
          ruffle = 1 + 0.22 * Math.sin(5 * psi + u * 60 + phase);
        const r = 0.034 * taper * ruffle,
          c = Math.cos(psi),
          d = Math.sin(psi);
        const n = normalize(add(scale(side, c), scale(up, d * 1.4)), up);
        const q = add(p, add(scale(side, c * r), scale(up, d * r * 0.62)));
        mesh.positions.push(q.x, q.y, q.z);
        mesh.normals.push(n.x, n.y, n.z);
        mesh.part.push(0);
        mesh.along.push(u);
        mesh.around.push(psi);
      }
    }
    for (let j = 0; j < segments; j++)
      for (let s = 0; s < sides; s++) {
        const a = start + j * (sides + 1) + s,
          b = a + sides + 1;
        mesh.indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
  }
}

export function addManubrium(mesh: OrganMesh): void {
  const radial = 128,
    rows = 40,
    start = mesh.positions.length / 3;
  const grid = revolve(manubriumPoint, radial, rows, 0, 1, 'axis');
  for (let k = 0; k < grid.coords.length / 2; k++) {
    mesh.positions.push(
      grid.positions[k * 3]!,
      grid.positions[k * 3 + 1]!,
      grid.positions[k * 3 + 2]!,
    );
    mesh.normals.push(
      grid.normals[k * 3]!,
      grid.normals[k * 3 + 1]!,
      grid.normals[k * 3 + 2]!,
    );
    mesh.part.push(1);
    mesh.along.push(grid.coords[k * 2 + 1]!);
    mesh.around.push(grid.coords[k * 2]! * TAU);
  }
  for (const index of grid.indices) mesh.indices.push(start + index);
}

/** Eight small sense organs in the marginal notches. */
export function addRhopalia(mesh: OrganMesh, shape?: BellShape): void {
  const bands = 6,
    sides = 10;
  for (let k = 0; k < 8; k++) {
    const angle = (k * Math.PI) / 4,
      rim = exumbrella(angle, 0.975, shape),
      n = surfaceNormal(
        (a, v) => exumbrella(a, v, shape),
        angle,
        0.975,
        bellCenter,
      );
    const center = add(rim, scale(n, -0.018)),
      start = mesh.positions.length / 3;
    for (let j = 0; j <= bands; j++)
      for (let s = 0; s <= sides; s++) {
        const theta = (j / bands) * Math.PI,
          phi = (s / sides) * TAU;
        const d = vec(
          Math.sin(theta) * Math.cos(phi),
          Math.cos(theta),
          Math.sin(theta) * Math.sin(phi),
        );
        const q = add(center, vec(d.x * 0.016, d.y * 0.022, d.z * 0.016));
        mesh.positions.push(q.x, q.y, q.z);
        mesh.normals.push(d.x, d.y, d.z);
        mesh.part.push(2);
        mesh.along.push(k / 8);
        mesh.around.push(phi);
      }
    for (let j = 0; j < bands; j++)
      for (let s = 0; s < sides; s++) {
        const a = start + j * (sides + 1) + s,
          b = a + sides + 1;
        mesh.indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
  }
}

/** Vertex and triangle budget of the hero bell, fixed at construction. */
export const BELL_RESOLUTION = {
  exumbrella: { radial: 256, rows: 96 },
  subumbrella: { radial: 256, rows: 80 },
  skirt: { radial: 256, rows: 20 },
} as const;

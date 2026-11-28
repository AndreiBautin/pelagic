/** Local hammerhead: +Z forward, +Y up. Rest pose only; articulation is separate. */

export interface HammerheadGeometry {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  flex: Float32Array;
  part: Float32Array;
  bindZ: Float32Array;
  bindY: Float32Array;
}

interface Surface {
  positions: number[];
  part: number[];
  indices: number[];
}

const AROUND = 40;
const NOSE_Z = 1.4;
const TAIL_Z = -2.5;

const clamp = (value: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, value));

const pow01 = (value: number, exponent: number): number =>
  Math.pow(Math.max(0, Math.min(1, value)), exponent);

function add(
  surface: Surface,
  x: number,
  y: number,
  z: number,
  part: number,
): number {
  const index = surface.positions.length / 3;
  surface.positions.push(x, y, z);
  surface.part.push(part);
  return index;
}

function quad(
  surface: Surface,
  a: number,
  b: number,
  c: number,
  d: number,
): void {
  surface.indices.push(a, c, b, c, d, b);
}

/** Stations run from the peduncle toward the nose so ring index grows with +Z. */
function trunkStations(): { z: number; rx: number; ry: number }[] {
  const authored = [
    [-1.58, 0.055, 0.05],
    [-1.28, 0.12, 0.1],
    [-0.95, 0.22, 0.18],
    [-0.58, 0.33, 0.28],
    [-0.2, 0.4, 0.35],
    [0.12, 0.43, 0.37],
    [0.38, 0.36, 0.28],
    [0.58, 0.32, 0.18],
    [0.78, 0.26, 0.13],
    [0.96, 0.2, 0.1],
    [1.12, 0.12, 0.07],
    [1.26, 0.055, 0.04],
    [1.4, 0.02, 0.016],
  ];
  const dense: { z: number; rx: number; ry: number }[] = [];
  for (let i = 0; i < authored.length - 1; i++) {
    const a = authored[i]!;
    const b = authored[i + 1]!;
    const steps = 3;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      dense.push({
        z: a[0]! + (b[0]! - a[0]!) * t,
        rx: a[1]! + (b[1]! - a[1]!) * t,
        ry: a[2]! + (b[2]! - a[2]!) * t,
      });
    }
  }
  const last = authored[authored.length - 1]!;
  dense.push({ z: last[0]!, rx: last[1]!, ry: last[2]! });
  return dense;
}

function sculptTrunk(
  z: number,
  angle: number,
  rx: number,
  ry: number,
  scallop: number,
  girth: number,
): { x: number; y: number; z: number; part: number } {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const side = pow01(Math.abs(cosine), 0.42);
  const head = clamp((z - 0.5) / 0.72, 0, 1);
  const widen = 1 + head * 5.15 * side;
  const squash = 1 - head * 0.42 * side;
  let x = cosine * rx * widen * girth;
  let y = sine * ry * squash * girth;
  let zz = z - head * pow01(side, 1.05) * 0.22;
  zz += head * Math.sin(side * Math.PI * 5 + scallop) * 0.028 * side;
  if (y < 0 && z > 0.85) zz -= head * clamp(-y / 0.08, 0, 1) * 0.07;
  const eyeCenter = 0.86;
  const eyeZ = 0.9;
  const eyeDx = (Math.abs(x) - eyeCenter) / 0.07;
  const eyeDz = (zz - eyeZ) / 0.09;
  const eye = Math.exp(-(eyeDx * eyeDx + eyeDz * eyeDz)) * (y > -0.02 ? 1 : 0);
  y += eye * 0.055;
  x += Math.sign(cosine || 1) * eye * 0.02;
  let part = 0;
  if (eye > 0.45) part = 1;
  const gillSide = clamp((Math.abs(x) - 0.18) / 0.16, 0, 1);
  const gillDy = (y + 0.01) / 0.07;
  const gillHeight = Math.exp(-(gillDy * gillDy));
  for (let gill = 0; gill < 5; gill++) {
    const gz = 0.24 - gill * 0.08;
    const gillDz = (zz - gz) / 0.011;
    const band = Math.exp(-(gillDz * gillDz)) * gillHeight * gillSide;
    x -= Math.sign(x || cosine || 1) * band * 0.02;
  }
  return { x, y, z: zz, part };
}

function addTrunk(surface: Surface, scallop: number, girth: number): void {
  const stations = trunkStations();
  const rings: number[][] = [];
  for (const station of stations) {
    const ring: number[] = [];
    for (let i = 0; i < AROUND; i++) {
      const angle = (i / AROUND) * Math.PI * 2;
      const point = sculptTrunk(
        station.z,
        angle,
        station.rx,
        station.ry,
        scallop,
        girth,
      );
      ring.push(add(surface, point.x, point.y, point.z, point.part));
    }
    rings.push(ring);
  }
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < AROUND; i++) {
      const i2 = (i + 1) % AROUND;
      const a = rings[j]![i]!;
      const b = rings[j]![i2]!;
      const c = rings[j + 1]![i]!;
      const d = rings[j + 1]![i2]!;
      quad(surface, a, b, c, d);
    }
  }
  const nose = add(surface, 0, 0.004, NOSE_Z + 0.02, 0);
  const noseRing = rings[rings.length - 1]!;
  for (let i = 0; i < AROUND; i++) {
    const i2 = (i + 1) % AROUND;
    surface.indices.push(nose, noseRing[i]!, noseRing[i2]!);
  }
}

type V3 = [number, number, number];

const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a: V3, scale: number): V3 => [
  a[0] * scale,
  a[1] * scale,
  a[2] * scale,
];
const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit3 = (a: V3): V3 => {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Quadratic Bezier. t is clamped so a fractional power is never fed a negative. */
function bezier(a: V3, control: V3, b: V3, t: number): V3 {
  const u = 1 - clamp(t, 0, 1);
  const v = clamp(t, 0, 1);
  return add3(add3(mul3(a, u * u), mul3(control, 2 * u * v)), mul3(b, v * v));
}

function bezierTangent(a: V3, control: V3, b: V3, t: number): V3 {
  const v = clamp(t, 0, 1);
  return add3(
    mul3(sub3(control, a), 2 * (1 - v)),
    mul3(sub3(b, control), 2 * v),
  );
}

/**
 * One swept fin. Leading and trailing edges are separate curves that meet at
 * a single tip, so the planform ends in a point instead of a square chord.
 * Thickness is offset along the local blade normal, not along world Y.
 */
function addFin(
  surface: Surface,
  leadRoot: V3,
  leadControl: V3,
  trailRoot: V3,
  trailControl: V3,
  tip: V3,
  steps: number,
  around: number,
  thickness: number,
  camber: number,
  preferred: V3,
): void {
  const rings: number[][] = [];
  let frame: V3 = unit3(preferred);
  for (let j = 0; j < steps; j++) {
    const u = j / steps;
    const lead = bezier(leadRoot, leadControl, tip, u);
    const trail = bezier(trailRoot, trailControl, tip, u);
    const chord = sub3(trail, lead);
    const span = add3(
      bezierTangent(leadRoot, leadControl, tip, u),
      bezierTangent(trailRoot, trailControl, tip, u),
    );
    const sided = cross3(span, chord);
    if (Math.hypot(sided[0], sided[1], sided[2]) > 1e-6) {
      frame = unit3(sided);
      if (dot3(frame, preferred) < 0) frame = mul3(frame, -1);
    }
    const taper = Math.pow(Math.max(0, 1 - u), 0.72);
    const ring: number[] = [];
    for (let s = 0; s < around; s++) {
      const turn = s / around;
      const v = turn <= 0.5 ? turn * 2 : (1 - turn) * 2;
      const side = turn <= 0.5 ? 1 : -1;
      const profile = Math.sin(Math.PI * clamp(v, 0, 1));
      const center = add3(lead, mul3(chord, v));
      const offset =
        camber * profile * taper + side * thickness * profile * taper;
      const point = add3(center, mul3(frame, offset));
      ring.push(add(surface, point[0], point[1], point[2], 3));
    }
    rings.push(ring);
  }
  const point = add(surface, tip[0], tip[1], tip[2], 3);
  const indexStart = surface.indices.length;
  for (let j = 0; j < rings.length - 1; j++) {
    for (let s = 0; s < around; s++) {
      const s2 = (s + 1) % around;
      quad(
        surface,
        rings[j]![s]!,
        rings[j]![s2]!,
        rings[j + 1]![s]!,
        rings[j + 1]![s2]!,
      );
    }
  }
  const last = rings[rings.length - 1]!;
  for (let s = 0; s < around; s++) {
    const s2 = (s + 1) % around;
    surface.indices.push(last[s]!, last[s2]!, point);
  }
  const ia = surface.indices[indexStart]! * 3;
  const ib = surface.indices[indexStart + 1]! * 3;
  const ic = surface.indices[indexStart + 2]! * 3;
  const positions = surface.positions;
  const ab: V3 = [
    positions[ib]! - positions[ia]!,
    positions[ib + 1]! - positions[ia + 1]!,
    positions[ib + 2]! - positions[ia + 2]!,
  ];
  const ac: V3 = [
    positions[ic]! - positions[ia]!,
    positions[ic + 1]! - positions[ia + 1]!,
    positions[ic + 2]! - positions[ia + 2]!,
  ];
  if (dot3(cross3(ab, ac), preferred) < 0) {
    for (let t = indexStart; t < surface.indices.length; t += 3) {
      const swap = surface.indices[t + 1]!;
      surface.indices[t + 1] = surface.indices[t + 2]!;
      surface.indices[t + 2] = swap;
    }
  }
}

function addFins(surface: Surface): void {
  const pectoral = (sign: number): void => {
    addFin(
      surface,
      [sign * 0.28, -0.05, 0.34],
      [sign * 0.72, -0.08, 0.28],
      [sign * 0.16, -0.1, -0.02],
      [sign * 0.4, -0.16, 0.02],
      [sign * 0.8, -0.2, -0.28],
      16,
      8,
      0.02,
      0.004,
      [0, 1, 0],
    );
  };
  pectoral(1);
  pectoral(-1);
  addFin(
    surface,
    [0, 0.34, 0.18],
    [0.02, 0.74, 0.14],
    [0, 0.26, -0.32],
    [0, 0.4, -0.06],
    [0.012, 0.86, -0.16],
    16,
    8,
    0.016,
    0.003,
    [1, 0, 0],
  );
  addFin(
    surface,
    [0, 0.15, -0.94],
    [0, 0.3, -1.0],
    [0, 0.11, -1.2],
    [0, 0.18, -1.12],
    [0, 0.34, -1.16],
    10,
    8,
    0.008,
    0.001,
    [1, 0, 0],
  );
  const pelvic = (sign: number): void => {
    addFin(
      surface,
      [sign * 0.12, -0.14, -0.5],
      [sign * 0.36, -0.2, -0.58],
      [sign * 0.08, -0.12, -0.82],
      [sign * 0.18, -0.18, -0.72],
      [sign * 0.4, -0.28, -0.9],
      10,
      8,
      0.008,
      0.001,
      [0, -1, 0],
    );
  };
  pelvic(1);
  pelvic(-1);
  addFin(
    surface,
    [0, -0.12, -0.9],
    [0, -0.26, -1.02],
    [0, -0.08, -1.18],
    [0, -0.14, -1.08],
    [0, -0.3, -1.28],
    8,
    6,
    0.006,
    0.001,
    [1, 0, 0],
  );
  addFin(
    surface,
    [0.01, 0.08, -1.58],
    [0.06, 0.5, -1.78],
    [0, 0.02, -1.74],
    [0.01, 0.16, -1.78],
    [0.03, 0.58, TAIL_Z],
    18,
    8,
    0.02,
    0.004,
    [1, 0, 0],
  );
  addFin(
    surface,
    [0, -0.04, -1.58],
    [0.02, -0.28, -1.68],
    [0, 0.0, -1.72],
    [0, -0.08, -1.7],
    [-0.01, -0.36, -2.04],
    14,
    8,
    0.014,
    0.003,
    [1, 0, 0],
  );
}

function accumulateNormals(geometry: HammerheadGeometry): void {
  const { positions, normals, indices } = geometry;
  normals.fill(0);
  for (let t = 0; t < indices.length; t += 3) {
    const ia = indices[t]! * 3;
    const ib = indices[t + 1]! * 3;
    const ic = indices[t + 2]! * 3;
    const abx = positions[ib]! - positions[ia]!;
    const aby = positions[ib + 1]! - positions[ia + 1]!;
    const abz = positions[ib + 2]! - positions[ia + 2]!;
    const acx = positions[ic]! - positions[ia]!;
    const acy = positions[ic + 1]! - positions[ia + 1]!;
    const acz = positions[ic + 2]! - positions[ia + 2]!;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    for (const index of [ia, ib, ic]) {
      normals[index]! += nx;
      normals[index + 1]! += ny;
      normals[index + 2]! += nz;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!);
    if (length < 1e-8) {
      normals[i] = 0;
      normals[i + 1] = 1;
      normals[i + 2] = 0;
    } else {
      normals[i]! /= length;
      normals[i + 1]! /= length;
      normals[i + 2]! /= length;
    }
  }
}

export function buildHammerhead(random: () => number): HammerheadGeometry {
  const scallop = (random() - 0.5) * 0.7;
  const girth = 1 + (random() - 0.5) * 0.03;
  const surface: Surface = { positions: [], part: [], indices: [] };
  addTrunk(surface, scallop, girth);
  addFins(surface);
  const count = surface.positions.length / 3;
  const positions = Float32Array.from(surface.positions);
  const geometry: HammerheadGeometry = {
    positions,
    normals: new Float32Array(positions.length),
    indices: Uint32Array.from(surface.indices),
    flex: new Float32Array(count),
    part: Float32Array.from(surface.part),
    bindZ: new Float32Array(count),
    bindY: new Float32Array(count),
  };
  accumulateNormals(geometry);
  const rim = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    if (geometry.part[i]! > 1.5) continue;
    const x = positions[i * 3]!;
    const z = positions[i * 3 + 2]!;
    if (z < 0.55) continue;
    const key = Math.round(z * 24);
    const current = rim.get(key);
    if (
      current === undefined ||
      Math.abs(x) > Math.abs(positions[current * 3]!)
    )
      rim.set(key, i);
  }
  for (const index of rim.values()) {
    const x = positions[index * 3]!;
    if (Math.abs(x) < 0.45 || geometry.part[index]! === 1) continue;
    const y = positions[index * 3 + 1]!;
    const z = positions[index * 3 + 2]!;
    const nx = Math.sign(x);
    const ny = y * 0.35;
    const nz = (z - 0.85) * 0.25;
    const length = Math.hypot(nx, ny, nz) || 1;
    geometry.normals[index * 3] = nx / length;
    geometry.normals[index * 3 + 1] = ny / length;
    geometry.normals[index * 3 + 2] = nz / length;
  }
  for (let i = 0; i < count; i++) {
    const z = positions[i * 3 + 2]!;
    geometry.bindZ[i] = z;
    geometry.bindY[i] = positions[i * 3 + 1]!;
    geometry.flex[i] = clamp((NOSE_Z - z) / (NOSE_Z - TAIL_Z), 0, 1);
  }
  return geometry;
}

export const HAMMERHEAD_MOTION = {
  rate: 1.65,
  sway: 0.16,
  sweep: 0.48,
  peduncle: -1.56,
};

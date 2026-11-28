import { vec, type Vec3 } from '../simulation/math';

/**
 * Pure, Three.js-free authored geometry for the manta ray companion.
 *
 * Local frame: forward +Z, up +Y, the disc's midplane near y = 0. The disc is
 * ONE closed surface of revolution-like construction: every spanwise station
 * carries an airfoil loop (dorsal from leading to trailing edge, then ventral
 * back), so wings and the domed body are a single continuously curved skin
 * with real thickness. Stations are mirrored exactly in x. Cephalic lobes,
 * eyes and the small dorsal fin form one detail mesh; the whip tail is a
 * tapered tube. The vertex shaders add the travelling wing wave (mirrored
 * here by `wingWave` for tests); geometry itself is static.
 */

export const MANTA = {
  /** Half wingspan at rest (individuals vary by +-2%). */
  halfSpan: 2.7,
  /** Leading edge of the head between the cephalic lobes. */
  headZ: 1.15,
  /** Cephalic lobe tips. */
  lobeZ: 1.42,
  /** Rear of the central disc at the tail root. */
  bodyRearZ: -1.1,
  /** Whip tail tip. */
  tailZ: -3.4,
} as const;

/** Resolution budget, fixed at construction. */
export const MANTA_RESOLUTION = {
  /** Spanwise stations across the full span (odd: includes the midline). */
  span: 201,
  /** Airfoil loop samples per station (seam duplicated). */
  loop: 112,
  lobe: { along: 48, around: 18 },
  eye: { bands: 10, sides: 16 },
  fin: { along: 20, height: 8 },
  tail: { along: 150, sides: 8 },
  sparkles: 1600,
} as const;

/** Seeded individuality; zero/unit values give the reference animal. */
export interface MantaShape {
  span: number;
  lobeCurl: number;
  tail: number;
  patch: number;
}
export const REFERENCE_SHAPE: MantaShape = {
  span: 1,
  lobeCurl: 0.5,
  tail: 1,
  patch: 0.5,
};

const TAU = Math.PI * 2;
const EDGE_SOFT = 0.04;
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** Smooth, even |x| / halfSpan: exactly 0 at the midline and 1 at the tip. */
export function spanFraction(x: number, halfSpan: number): number {
  const s = Math.abs(x) / halfSpan;
  return (
    (Math.sqrt(s * s + EDGE_SOFT * EDGE_SOFT) - EDGE_SOFT) /
    (Math.sqrt(1 + EDGE_SOFT * EDGE_SOFT) - EDGE_SOFT)
  );
}

/** Leading edge z: a broad head sweeping into falcate wingtips. */
export function leadingEdge(s: number): number {
  const notch = 0.05 * Math.exp(-((s / 0.085) ** 2));
  return MANTA.headZ - 0.9 * s - 1.15 * Math.pow(clamp01(s), 2.2) - notch;
}

/** Chord: full disc length at the midline, closing to zero at the tip. */
export function chord(s: number): number {
  const c0 = MANTA.headZ - MANTA.bodyRearZ;
  return c0 * Math.pow(1 - clamp01(s), 0.75) * (1 - 0.55 * clamp01(s));
}

/** Closed-trailing-edge airfoil half thickness for unit thickness. */
function airfoil(xi: number): number {
  const x = clamp01(xi);
  return (
    5 *
    (0.2969 * Math.sqrt(x) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1036 * x * x * x * x)
  );
}

/** Raised central body: thick dome over the head and gut, fading outward. */
function dome(x: number, z: number): number {
  return (
    0.19 * Math.exp(-((x / 0.42) ** 2) - ((z - 0.15) / 0.95) ** 2) +
    0.04 * Math.exp(-((x / 0.8) ** 2) - ((z - 0.3) / 0.6) ** 2)
  );
}

/**
 * Point on the disc. `sigma` in [-1, 1] across the span, `theta` in
 * [0, 2pi] around the airfoil: 0 leading edge, pi trailing edge, (0, pi)
 * dorsal, (pi, 2pi) ventral. Exactly mirrored in x.
 */
export function discPoint(
  sigma: number,
  theta: number,
  shape: MantaShape = REFERENCE_SHAPE,
): Vec3 {
  const H = MANTA.halfSpan * shape.span,
    side = sigma < 0 ? -1 : 1,
    ax = Math.min(1, Math.abs(sigma)) * H,
    s = spanFraction(ax, H);
  const xi = (1 - Math.cos(theta)) / 2,
    dorsal = Math.sin(theta) >= 0;
  const c = chord(s),
    le = leadingEdge(s),
    z = le - xi * c;
  const edge = Math.pow(clamp01(4 * xi * (1 - xi)), 0.6);
  // Rounded trailing edge: like the leading edge it closes as sqrt(1 - xi),
  // so the loop turns smoothly instead of folding into a crease.
  const wing =
    0.075 * c * airfoil(xi) + 0.045 * c * Math.sqrt(1 - xi) * xi ** 4;
  const body = dome(ax, z) * edge;
  const camber = 0.035 * c * 4 * xi * (1 - xi) - 0.13 * s * s;
  const y = dorsal
    ? camber + wing * 1.15 + body * 0.78
    : camber - wing * 0.85 - body * 0.32;
  return vec(side * ax, y, z);
}

/** Outward normal by central differences; mirrored exactly with the surface. */
export function discNormal(
  sigma: number,
  theta: number,
  shape: MantaShape = REFERENCE_SHAPE,
): Vec3 {
  const side = sigma < 0 ? -1 : 1,
    a = Math.min(Math.abs(sigma), 1 - 2e-3),
    e = 1e-4,
    // The airfoil parameter is stationary at both edges, so the loop
    // derivative uses a wider (still sub-grid) step there.
    et = 1e-2;
  const p = (u: number, t: number) => discPoint(u, t, shape);
  const ds = sub(p(a + e, theta), p(Math.max(0, a - e), theta)),
    dt = sub(p(a, theta + et), p(a, theta - et));
  let n = cross(ds, dt);
  const l = Math.hypot(n.x, n.y, n.z);
  if (!(l > 1e-14)) n = vec(0, 0, Math.cos(theta) >= 0 ? 1 : -1);
  else n = vec(n.x / l, n.y / l, n.z / l);
  // At the exact midline the mirrored difference has no x component.
  return vec(sigma === 0 ? 0 : side * n.x, n.y, n.z);
}

const sub = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
const cross = (a: Vec3, b: Vec3): Vec3 =>
  vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return vec(a.x / l, a.y / l, a.z / l);
};

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  /** Per-vertex (part id, coordinate a, coordinate b). */
  surface: Float32Array;
  indices: Uint32Array;
}

/** Part ids carried in `surface.x`. */
export const MANTA_PART = {
  disc: 0,
  lobe: 1,
  eye: 2,
  fin: 3,
  tail: 4,
} as const;

/** Grid of `rows` x `cols` vertices into triangles (row-major). */
function gridIndices(
  rows: number,
  cols: number,
  out: Uint32Array,
  at: number,
  base: number,
): number {
  for (let i = 0; i < rows - 1; i++)
    for (let k = 0; k < cols - 1; k++) {
      const a = base + i * cols + k,
        b = a + cols,
        c = a + 1,
        d = b + 1;
      out[at++] = a;
      out[at++] = b;
      out[at++] = c;
      out[at++] = b;
      out[at++] = d;
      out[at++] = c;
    }
  return at;
}

/**
 * Loop angle for u in [0, 1], clustered (0.3x spacing) at the leading and
 * trailing edges where the section turns fastest, wider mid-chord.
 */
export function loopAngle(u: number): number {
  return TAU * (u - (0.7 * Math.sin(4 * Math.PI * u)) / (4 * Math.PI));
}

/** The whole disc: wings and domed body as one closed, mirrored skin. */
export function buildDisc(shape: MantaShape = REFERENCE_SHAPE): MeshData {
  const { span, loop } = MANTA_RESOLUTION,
    cols = loop + 1,
    count = span * cols;
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    surface = new Float32Array(count * 3),
    indices = new Uint32Array((span - 1) * loop * 6);
  for (let i = 0; i < span; i++) {
    const sigma = (2 * i) / (span - 1) - 1;
    for (let k = 0; k <= loop; k++) {
      // Seam column reuses theta 0 so both edges coincide exactly.
      const theta = k === loop ? 0 : loopAngle(k / loop),
        v = i * cols + k;
      const p = discPoint(sigma, theta, shape),
        n = discNormal(sigma, theta, shape);
      positions.set([p.x, p.y, p.z], v * 3);
      normals.set([n.x, n.y, n.z], v * 3);
      surface.set(
        [MANTA_PART.disc, sigma, k === loop ? 1 : theta / TAU],
        v * 3,
      );
    }
  }
  gridIndices(span, cols, indices, 0, 0);
  return { positions, normals, surface, indices };
}

/** Frame-based tube/blade sweep helper. */
interface Sweep {
  center: (u: number) => Vec3;
  /** Cross-section offset in the (side, up) frame for (u, angle). */
  section: (u: number, angle: number) => { a: number; b: number };
  side: Vec3;
}

function sweep(
  sw: Sweep,
  along: number,
  around: number,
  part: number,
  out: {
    p: number[];
    n: number[];
    s: number[];
    i: number[];
  },
): void {
  const base = out.p.length / 3,
    cols = around + 1;
  const pointAt = (u: number, angle: number): Vec3 => {
    const c = sw.center(u),
      t = norm(
        sub(sw.center(Math.min(1, u + 1e-3)), sw.center(Math.max(0, u - 1e-3))),
      );
    const up = norm(cross(sw.side, t)),
      side = norm(cross(t, up));
    const { a, b } = sw.section(u, angle);
    return vec(
      c.x + side.x * a + up.x * b,
      c.y + side.y * a + up.y * b,
      c.z + side.z * a + up.z * b,
    );
  };
  for (let j = 0; j <= along; j++) {
    const u = j / along;
    for (let k = 0; k <= around; k++) {
      const angle = k === around ? 0 : (k / around) * TAU;
      const p = pointAt(u, angle);
      // Normal from the swept surface; tips use a slightly inset sample.
      const uu = Math.min(1 - 2e-3, Math.max(2e-3, u)),
        e = 1e-3;
      const du = sub(pointAt(uu + e, angle), pointAt(uu - e, angle)),
        da = sub(pointAt(uu, angle + e), pointAt(uu, angle - e));
      let n = norm(cross(da, du));
      // Orient outward from the centreline.
      const c = sw.center(u),
        out1 = sub(p, c);
      if (n.x * out1.x + n.y * out1.y + n.z * out1.z < 0)
        n = vec(-n.x, -n.y, -n.z);
      out.p.push(p.x, p.y, p.z);
      out.n.push(n.x, n.y, n.z);
      out.s.push(part, u, k / around);
    }
  }
  // Pick the winding whose face normal points away from the centreline.
  const probe = (u: number, angle: number) => {
    const du = sub(pointAt(u + 1e-3, angle), pointAt(u - 1e-3, angle)),
      da = sub(pointAt(u, angle + 1e-3), pointAt(u, angle - 1e-3)),
      f = cross(da, du),
      o = sub(pointAt(u, angle), sw.center(u));
    return f.x * o.x + f.y * o.y + f.z * o.z;
  };
  const flip = probe(0.5, 0.4) < 0;
  for (let j = 0; j < along; j++)
    for (let k = 0; k < around; k++) {
      const a = base + j * cols + k,
        b = a + cols;
      if (flip) out.i.push(a, b, a + 1, b, b + 1, a + 1);
      else out.i.push(a, a + 1, b, b, a + 1, b + 1);
    }
}

/** Disc surface point above/below a planar (x, z): dorsal or ventral. */
export function discAt(
  x: number,
  z: number,
  dorsal: boolean,
  shape: MantaShape = REFERENCE_SHAPE,
): Vec3 {
  const H = MANTA.halfSpan * shape.span,
    s = spanFraction(x, H),
    xi = clamp01((leadingEdge(s) - z) / Math.max(1e-6, chord(s)));
  const theta = Math.acos(1 - 2 * xi);
  return discPoint(x / H, dorsal ? theta : TAU - theta, shape);
}

/** Paired cephalic lobes, both eyes and the dorsal fin in one mesh. */
export function buildDetail(shape: MantaShape = REFERENCE_SHAPE): MeshData {
  const out = {
    p: [] as number[],
    n: [] as number[],
    s: [] as number[],
    i: [] as number[],
  };
  const { lobe, eye, fin } = MANTA_RESOLUTION;
  for (const side of [1, -1]) {
    // Cephalic lobe: a flattened paddle rolled into a horn, curling inward.
    const curl = 0.5 + shape.lobeCurl;
    const base = vec(side * 0.3, -0.02, MANTA.headZ - 0.3);
    const tip = vec(side * 0.23, -0.12, MANTA.lobeZ);
    sweep(
      {
        center: (u) =>
          vec(
            base.x + (tip.x - base.x) * u - side * 0.03 * Math.sin(Math.PI * u),
            base.y + (tip.y - base.y) * u * u + 0.02 * Math.sin(Math.PI * u),
            base.z + (tip.z - base.z) * u,
          ),
        section: (u, angle) => {
          // Closed at both ends: grows out of the head, rounds off at the tip.
          const grow = Math.sin((Math.PI / 2) * Math.min(1, u / 0.3)),
            taper = grow * Math.sqrt(Math.max(0, 1 - u ** 4));
          const w = 0.085 * taper * (0.8 + 0.2 * u),
            t = 0.022 * taper;
          const c = Math.cos(angle),
            s = Math.sin(angle);
          // A vertical paddle (width along y) rolled into a C whose hollow
          // faces the mouth (thickness along x).
          return {
            a: w * c,
            b: side * (t * s - curl * 0.035 * c * c * taper),
          };
        },
        side: vec(0, 1, 0),
      },
      lobe.along,
      lobe.around,
      MANTA_PART.lobe,
      out,
    );
    // Eye: a small glossy dome set into the side of the head.
    const surfacePoint = discAt(side * 0.43, MANTA.headZ - 0.17, true, shape);
    const center = vec(
      surfacePoint.x + side * 0.004,
      surfacePoint.y - 0.022,
      surfacePoint.z,
    );
    const start = out.p.length / 3;
    for (let j = 0; j <= eye.bands; j++)
      for (let k = 0; k <= eye.sides; k++) {
        const th = (j / eye.bands) * Math.PI,
          ph = k === eye.sides ? 0 : (k / eye.sides) * TAU;
        const d = vec(
          Math.sin(th) * Math.cos(ph),
          Math.cos(th),
          Math.sin(th) * Math.sin(ph),
        );
        out.p.push(
          center.x + d.x * 0.034,
          center.y + d.y * 0.03,
          center.z + d.z * 0.038,
        );
        const n = norm(vec(d.x / 0.034, d.y / 0.03, d.z / 0.038));
        out.n.push(n.x, n.y, n.z);
        out.s.push(MANTA_PART.eye, j / eye.bands, k / eye.sides);
      }
    for (let j = 0; j < eye.bands; j++)
      for (let k = 0; k < eye.sides; k++) {
        const a = start + j * (eye.sides + 1) + k,
          b = a + eye.sides + 1;
        out.i.push(a, a + 1, b, b, a + 1, b + 1);
      }
  }
  // Small dorsal fin at the tail root, swept back.
  const finZ0 = MANTA.bodyRearZ + 0.32,
    finLength = 0.24;
  sweep(
    {
      center: (u) => {
        const z = finZ0 - finLength * u;
        const root = discAt(0, z, true, shape);
        return vec(0, root.y - 0.01, z);
      },
      section: (u, angle) => {
        const profile = Math.pow(
          Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.05)),
          0.8,
        );
        const height = 0.085 * profile * (1 - 0.35 * u);
        const c = Math.cos(angle),
          s = Math.sin(angle);
        // Blade: a thin vertical teardrop leaning back.
        const h = height * (0.5 + 0.5 * s);
        return { a: 0.007 * profile * c * (1 - 0.8 * (0.5 + 0.5 * s)), b: h };
      },
      side: vec(1, 0, 0),
    },
    fin.along,
    fin.height,
    MANTA_PART.fin,
    out,
  );
  return {
    positions: new Float32Array(out.p),
    normals: new Float32Array(out.n),
    surface: new Float32Array(out.s),
    indices: new Uint32Array(out.i),
  };
}

/** Tail centreline at w in [0, 1]: root inside the body to the whip tip. */
export function tailCenter(
  w: number,
  shape: MantaShape = REFERENCE_SHAPE,
): Vec3 {
  const z0 = MANTA.bodyRearZ + TAIL_ROOT_DEPTH,
    z1 = MANTA.bodyRearZ + (MANTA.tailZ - MANTA.bodyRearZ) * shape.tail;
  // The root starts mid-thickness inside the disc, so its open end is hidden.
  const y0 = (discAt(0, z0, true, shape).y + discAt(0, z0, false, shape).y) / 2;
  return vec(0, y0 - 0.06 * w * w, z0 + (z1 - z0) * w);
}
/** How far forward of the disc's rear edge the tail root sits. */
export const TAIL_ROOT_DEPTH = 0.42;

export const tailRadius = (w: number): number =>
  0.042 * Math.pow(1 - clamp01(w), 1.35) + 0.0022;

export function buildTail(shape: MantaShape = REFERENCE_SHAPE): MeshData {
  const out = {
    p: [] as number[],
    n: [] as number[],
    s: [] as number[],
    i: [] as number[],
  };
  sweep(
    {
      center: (w) => tailCenter(w, shape),
      section: (w, angle) => {
        const r = tailRadius(w);
        return { a: r * Math.cos(angle), b: r * 0.85 * Math.sin(angle) };
      },
      side: vec(1, 0, 0),
    },
    MANTA_RESOLUTION.tail.along,
    MANTA_RESOLUTION.tail.sides,
    MANTA_PART.tail,
    out,
  );
  return {
    positions: new Float32Array(out.p),
    normals: new Float32Array(out.n),
    surface: new Float32Array(out.s),
    indices: new Uint32Array(out.i),
  };
}

export interface SparkleData {
  positions: Float32Array;
  normals: Float32Array;
  /** (span fraction s, chord xi, seeded 0..1). */
  seed: Float32Array;
  count: number;
}

/**
 * Restrained dorsal highlights: specks lying just above the skin, densest
 * along the leading edges and shoulders, thin on the wing membrane.
 */
export function buildSparkles(
  random: () => number,
  shape: MantaShape = REFERENCE_SHAPE,
): SparkleData {
  const count = MANTA_RESOLUTION.sparkles,
    positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3),
    seed = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    let sigma = 0,
      xi = 0;
    for (let attempt = 0; attempt < 32; attempt++) {
      sigma = random() * 2 - 1;
      xi = random();
      const s = Math.abs(sigma),
        leading = Math.exp(-xi / 0.12),
        shoulder = Math.exp(
          -(((s - 0.22) / 0.12) ** 2) - ((xi - 0.3) / 0.2) ** 2,
        );
      const weight =
        (0.18 + 0.6 * leading + 0.5 * shoulder) * (1 - s * s * 0.6);
      if (random() < weight) break;
    }
    const theta = Math.acos(1 - 2 * Math.min(0.995, Math.max(0.005, xi)));
    const p = discPoint(sigma, theta, shape),
      n = discNormal(sigma, theta, shape);
    positions.set(
      [p.x + n.x * 0.006, p.y + n.y * 0.006, p.z + n.z * 0.006],
      i * 3,
    );
    normals.set([n.x, n.y, n.z], i * 3);
    seed.set([Math.abs(sigma), xi, random()], i * 3);
  }
  return { positions, normals, seed, count };
}

/** Wave constants shared with the vertex shaders (see manta-shaders.ts). */
export const WING_WAVE = {
  amplitude: 0.58,
  omega: 1.7,
  spanLag: 1.9,
  chordLag: 0.9,
  pulseBoost: 0.12,
} as const;

/** CPU mirror of the GLSL pulse envelope: 0 at rest, smooth rise and fall. */
export function pulseEnvelope(age: number): number {
  const sm = (e0: number, e1: number, x: number) => {
    const k = clamp01((x - e0) / (e1 - e0));
    return k * k * (3 - 2 * k);
  };
  return sm(0, 0.5, age) * (1 - sm(1, 2.6, age));
}

/**
 * CPU mirror of the GLSL wing wave: vertical displacement and its (x, z)
 * gradient for a rest point. Zero on the midline, growing toward the tip.
 */
export function wingWave(
  x: number,
  z: number,
  swim: number,
  pulseAge: number,
  halfSpan: number = MANTA.halfSpan,
): { h: number; dx: number; dz: number } {
  const e = 0.06,
    r = Math.sqrt(x * x + e * e),
    ax = r - e,
    dax = x / r;
  const s = Math.max(0, ax / halfSpan);
  const amp =
    WING_WAVE.amplitude *
    (1 + WING_WAVE.pulseBoost * pulseEnvelope(pulseAge)) *
    Math.pow(s, 1.7);
  const damp = ((amp * 1.7) / Math.max(s, 1e-4) / halfSpan) * dax;
  const phase =
    swim * WING_WAVE.omega - s * WING_WAVE.spanLag + z * WING_WAVE.chordLag;
  const dphase = (-WING_WAVE.spanLag / halfSpan) * dax;
  const sn = Math.sin(phase),
    cs = Math.cos(phase);
  return {
    h: amp * sn,
    dx: damp * sn + amp * cs * dphase,
    dz: amp * cs * WING_WAVE.chordLag,
  };
}

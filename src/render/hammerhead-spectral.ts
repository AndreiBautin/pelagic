import type { HammerheadGeometry } from './hammerhead-geometry';

/** Fixed cloud. Construction samples the real triangles; update only replays them. */
export const HAMMERHEAD_CLOUD = 32000;

export interface SpectralCloud {
  count: number;
  ia: Uint32Array;
  ib: Uint32Array;
  ic: Uint32Array;
  bu: Float32Array;
  bv: Float32Array;
  offset: Float32Array;
  flex: Float32Array;
  part: Float32Array;
  seed: Float32Array;
  size: Float32Array;
}

export const hammerheadCloudVertex = /* glsl */ `
  attribute float aFlex;
  attribute float aPart;
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uPulseAge;
  uniform float uGlow;
  uniform vec3 uTint;
  uniform float uPixelRatio;
  uniform float uViewportHeight;
  varying vec3 vLight;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    vec3 viewNormal = normalize(normalMatrix * normal);
    float facing = abs(dot(viewNormal, normalize(-view.xyz)));
    float limb = pow(clamp(1.0 - facing, 0.0, 1.0), 2.2);
    float hue = fract(aSeed * 7.13);
    vec3 turquoise = vec3(0.12, 0.78, 0.7);
    vec3 lilac = vec3(0.58, 0.42, 0.92);
    vec3 color = mix(turquoise, lilac, hue);
    color = mix(color, uTint, 0.16);
    float fin = step(2.5, aPart);
    float peak = mix(0.32, 0.26, fin) * (0.42 + 0.55 * limb);
    float pulseDelta = (aFlex - uPulseAge * 0.55) * 7.0;
    float pulse = exp(-pulseDelta * pulseDelta);
    pulse *= step(0.05, uPulseAge) * step(uPulseAge, 2.2);
    float breath = 0.9 + 0.1 * sin(uTime * 0.35 + aSeed * 12.0);
    float worldScale = length(modelMatrix[0].xyz);
    float px = aSize * worldScale * projectionMatrix[1][1] * 0.5 * uViewportHeight * uPixelRatio / max(0.5, -view.z);
    float minimum = 1.5 * uPixelRatio;
    gl_PointSize = clamp(px, minimum, 8.0 * uPixelRatio);
    float coverage = min(1.0, (px * px) / (minimum * minimum));
    vLight = color * peak * (breath + pulse * 0.35) * coverage * uGlow;
  }
`;

export const hammerheadCloudFragment = /* glsl */ `
  varying vec3 vLight;
  void main() {
    vec2 quad = gl_PointCoord - 0.5;
    float radius = dot(quad, quad) * 4.0;
    if (radius > 1.0) discard;
    float splat = exp(-radius * 3.1) * (1.0 - radius);
    gl_FragColor = vec4(clamp(vLight * splat, 0.0, 0.85), 0.0);
  }
`;

function areaOf(
  positions: Float32Array,
  a: number,
  b: number,
  c: number,
): number {
  const ax = positions[a * 3]! - positions[c * 3]!;
  const ay = positions[a * 3 + 1]! - positions[c * 3 + 1]!;
  const az = positions[a * 3 + 2]! - positions[c * 3 + 2]!;
  const bx = positions[b * 3]! - positions[c * 3]!;
  const by = positions[b * 3 + 1]! - positions[c * 3 + 1]!;
  const bz = positions[b * 3 + 2]! - positions[c * 3 + 2]!;
  const cx = ay * bz - az * by;
  const cy = az * bx - ax * bz;
  const cz = ax * by - ay * bx;
  return 0.5 * Math.hypot(cx, cy, cz);
}

/** Area-weighted samples on the built mesh, denser on the head and fins. */
export function planSpectral(
  geometry: HammerheadGeometry,
  random: () => number,
): SpectralCloud {
  const { positions, indices, part, flex, bindZ } = geometry;
  const triangles = indices.length / 3;
  const weights = new Float32Array(triangles);
  let total = 0;
  for (let t = 0; t < triangles; t++) {
    const a = indices[t * 3]!;
    const b = indices[t * 3 + 1]!;
    const c = indices[t * 3 + 2]!;
    const area = areaOf(positions, a, b, c);
    const fin = part[a]! > 2.5 || part[b]! > 2.5 || part[c]! > 2.5;
    const head = (bindZ[a]! + bindZ[b]! + bindZ[c]!) / 3 > 0.5 && !fin;
    const weight = area * (fin ? 1.7 : head ? 1.6 : 1);
    weights[t] = weight;
    total += weight;
  }
  const count = HAMMERHEAD_CLOUD;
  const cloud: SpectralCloud = {
    count,
    ia: new Uint32Array(count),
    ib: new Uint32Array(count),
    ic: new Uint32Array(count),
    bu: new Float32Array(count),
    bv: new Float32Array(count),
    offset: new Float32Array(count),
    flex: new Float32Array(count),
    part: new Float32Array(count),
    seed: new Float32Array(count),
    size: new Float32Array(count),
  };
  const write = (cursor: number, triangle: number): void => {
    const a = indices[triangle * 3]!;
    const b = indices[triangle * 3 + 1]!;
    const c = indices[triangle * 3 + 2]!;
    let u = random();
    let v = random();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    const fin = part[a]! > 2.5 || part[b]! > 2.5 || part[c]! > 2.5;
    const interior = random();
    cloud.ia[cursor] = a;
    cloud.ib[cursor] = b;
    cloud.ic[cursor] = c;
    cloud.bu[cursor] = u;
    cloud.bv[cursor] = v;
    cloud.offset[cursor] =
      interior < 0.62 ? 0 : -(0.2 + 0.8 * random()) * (fin ? 0.012 : 0.07);
    cloud.flex[cursor] = flex[a]! * u + flex[b]! * v + flex[c]! * w;
    cloud.part[cursor] = fin ? 3 : part[a]!;
    const seed = random();
    cloud.seed[cursor] = seed;
    cloud.size[cursor] = (fin ? 0.013 : 0.0105) * (0.62 + 0.7 * seed);
  };
  if (total > 0) {
    let cursor = 0;
    let walked = 0;
    const step = total / count;
    let credit = random() * step;
    for (let t = 0; t < triangles && cursor < count; t++) {
      walked += weights[t]!;
      while (cursor < count && walked > credit) {
        write(cursor, t);
        cursor += 1;
        credit += step;
      }
    }
    let fallback = 0;
    while (cursor < count) {
      const triangle = Math.min(
        triangles - 1,
        Math.floor(random() * triangles),
      );
      if (weights[triangle]! > 0 || fallback > triangles) {
        write(cursor, triangle);
        cursor += 1;
      }
      fallback += 1;
    }
  }
  return cloud;
}

/** Replay barycentric samples on the articulated vertices. No allocation. */
export function placeSpectral(
  cloud: SpectralCloud,
  positions: Float32Array,
  normals: Float32Array,
  out: Float32Array,
  outNormals: Float32Array,
): void {
  for (let i = 0; i < cloud.count; i++) {
    const u = cloud.bu[i]!;
    const v = cloud.bv[i]!;
    const w = 1 - u - v;
    const a = cloud.ia[i]! * 3;
    const b = cloud.ib[i]! * 3;
    const c = cloud.ic[i]! * 3;
    const x = positions[a]! * u + positions[b]! * v + positions[c]! * w;
    const y =
      positions[a + 1]! * u + positions[b + 1]! * v + positions[c + 1]! * w;
    const z =
      positions[a + 2]! * u + positions[b + 2]! * v + positions[c + 2]! * w;
    let nx = normals[a]! * u + normals[b]! * v + normals[c]! * w;
    let ny = normals[a + 1]! * u + normals[b + 1]! * v + normals[c + 1]! * w;
    let nz = normals[a + 2]! * u + normals[b + 2]! * v + normals[c + 2]! * w;
    const length = Math.hypot(nx, ny, nz);
    if (length > 1e-6) {
      nx /= length;
      ny /= length;
      nz /= length;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }
    const lift = cloud.offset[i]!;
    out[i * 3] = x + nx * lift;
    out[i * 3 + 1] = y + ny * lift;
    out[i * 3 + 2] = z + nz * lift;
    outNormals[i * 3] = nx;
    outNormals[i * 3 + 1] = ny;
    outNormals[i * 3 + 2] = nz;
  }
}

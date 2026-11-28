export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const clamp = (x: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, x));
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Mixed seeds avoid adjacent, shifted LCG samples between model streams. */
export function forkRandom(random: () => number, stream: number): () => number {
  let seed =
    (Math.floor(random() * 0x1_0000_0000) + Math.imul(stream, 0x9e3779b9)) >>>
    0;
  seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
  seed = Math.imul(seed ^ (seed >>> 13), 0xc2b2ae35);
  return seededRandom((seed ^ (seed >>> 16)) >>> 0);
}

export function bellPoint(angle: number, t: number): Vec3 {
  const phi = t * 1.77;
  const scallop = 1 + 0.028 * Math.cos(angle * 16) * Math.pow(t, 7);
  const radius = Math.sin(phi) * scallop;
  return vec(
    Math.cos(angle) * radius,
    Math.cos(phi) * 0.82 + 0.28,
    Math.sin(angle) * radius,
  );
}

export function contraction(time: number): number {
  return Math.pow((Math.sin(time * 2.15) + 1) * 0.5, 3);
}

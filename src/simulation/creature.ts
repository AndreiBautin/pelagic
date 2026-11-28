import {
  bellPoint,
  clamp,
  contraction,
  distance,
  vec,
  type Vec3,
} from './math';
export const STEP = 1 / 90;
export const RIPPLE_SPEED = 3.8;
export interface Filament {
  angle: number;
  length: number;
  oral: boolean;
  points: Vec3[];
  previous: Vec3[];
}
export interface Ripple {
  origin: Vec3;
  start: number;
  arrival: number;
  responded: boolean;
}
export class Creature {
  time = 0;
  readonly position = vec(0, 0.65, 0);
  readonly target = vec();
  attracted = false;
  current = 0.45;
  readonly filaments: Filament[] = [];
  readonly ripples: Ripple[] = [];
  responseTime = -100;
  responses = 0;
  private accumulator = 0;
  private velocity = vec();
  private readonly breadth: number;
  constructor(random: () => number, count = 36, breadth = 1) {
    this.breadth = breadth;
    for (let i = 0; i < count + 4; i++) {
      const oral = i >= count;
      const angle = (oral ? (i - count) / 4 : i / count) * Math.PI * 2;
      const length = oral ? 2.85 : 3.1 + random() * 1.4;
      const n = oral ? 85 : 65;
      const anchor = this.anchor(angle, oral);
      const points = Array.from({ length: n }, (_, j) =>
        vec(
          anchor.x + (Math.sin(j * 0.12 + angle) * 0.025 * j) / n,
          anchor.y - (j / (n - 1)) * length,
          anchor.z,
        ),
      );
      this.filaments.push({
        angle,
        length,
        oral,
        points,
        previous: points.map((p) => ({ ...p })),
      });
    }
  }
  get squeeze(): number {
    return contraction(this.time);
  }
  get scale(): Vec3 {
    return vec(
      this.breadth * (1 - this.squeeze * 0.17),
      1 + this.squeeze * 0.13,
      this.breadth * (1 - this.squeeze * 0.17),
    );
  }
  anchor(angle: number, oral: boolean): Vec3 {
    const p = bellPoint(angle, oral ? 0.34 : 0.98);
    const s = this.scale;
    return vec(
      this.position.x + p.x * s.x,
      this.position.y + (oral ? 0.17 : p.y) * s.y,
      this.position.z + p.z * s.z,
    );
  }
  attract(point: Vec3): void {
    if (![point.x, point.y, point.z].every(Number.isFinite)) return;
    this.target.x = clamp(point.x, -2.6, 2.6);
    this.target.y = clamp(point.y, 0.1, 1.0);
    this.target.z = clamp(point.z, -1, 1);
    this.attracted = true;
  }
  pulse(origin: Vec3): boolean {
    if (![origin.x, origin.y, origin.z].every(Number.isFinite)) return false;
    if (this.ripples.length >= 8) return false;
    this.ripples.push({
      origin: { ...origin },
      start: this.time,
      arrival: this.time + distance(origin, this.position) / RIPPLE_SPEED,
      responded: false,
    });
    return true;
  }
  advance(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    this.accumulator += Math.min(seconds, 0.1);
    while (this.accumulator + 1e-10 >= STEP) {
      this.step();
      this.accumulator -= STEP;
    }
  }
  private step(): void {
    this.time += STEP;
    const destination = this.attracted
      ? this.target
      : vec(
          Math.sin(this.time * 0.17) * 0.36,
          0.55 + Math.sin(this.time * 0.29) * 0.22,
          Math.sin(this.time * 0.13) * 0.2,
        );
    for (const axis of ['x', 'y', 'z'] as const) {
      this.velocity[axis] +=
        ((destination[axis] - this.position[axis]) * 0.65 -
          this.velocity[axis] * 1.6) *
        STEP;
      this.position[axis] += this.velocity[axis] * STEP;
    }
    this.position.y += Math.cos(this.time * 2.15) * 0.00038;
    for (let k = this.ripples.length - 1; k >= 0; k--) {
      const ripple = this.ripples[k]!;
      if (
        !ripple.responded &&
        (this.time - ripple.start) * RIPPLE_SPEED >=
          distance(ripple.origin, this.position)
      ) {
        ripple.responded = true;
        this.responseTime = this.time;
        this.responses++;
      }
      if (this.time - ripple.start > 5) this.ripples.splice(k, 1);
    }
    for (const filament of this.filaments) {
      const { points, previous, angle, length, oral } = filament;
      const segment = length / (points.length - 1);
      const anchor = this.anchor(angle, oral);
      Object.assign(points[0]!, anchor);
      Object.assign(previous[0]!, anchor);
      for (let j = 1; j < points.length; j++) {
        const p = points[j]!,
          old = previous[j]!;
        const x = p.x,
          y = p.y,
          z = p.z;
        const fade = j / (points.length - 1);
        p.x +=
          (p.x - old.x) * 0.985 +
          STEP *
            STEP *
            (Math.sin(this.time * 0.7 + y * 1.6 + angle) * this.current * 0.8 +
              Math.cos(this.time * 0.34 + z) * 0.12) *
            fade;
        p.y += (p.y - old.y) * 0.985 - STEP * STEP * (oral ? 0.55 : 0.8);
        p.z +=
          (p.z - old.z) * 0.985 +
          STEP *
            STEP *
            Math.cos(this.time * 0.57 + x + angle) *
            this.current *
            0.6 *
            fade;
        old.x = x;
        old.y = y;
        old.z = z;
      }
      for (let iteration = 0; iteration < 6; iteration++) {
        Object.assign(points[0]!, anchor);
        for (let j = 1; j < points.length; j++) {
          const a = points[j - 1]!,
            b = points[j]!;
          const dx = b.x - a.x,
            dy = b.y - a.y,
            dz = b.z - a.z;
          const d = Math.hypot(dx, dy, dz) || 1;
          const correction = (d - segment) / d;
          const weight = j === 1 ? 1 : 0.5;
          b.x -= dx * correction * weight;
          b.y -= dy * correction * weight;
          b.z -= dz * correction * weight;
          if (j > 1) {
            a.x += dx * correction * 0.5;
            a.y += dy * correction * 0.5;
            a.z += dz * correction * 0.5;
          }
        }
      }
    }
  }
}

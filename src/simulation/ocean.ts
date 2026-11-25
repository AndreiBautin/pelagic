import { clamp, distance, vec, type Vec3 } from './math';
export type Species = 'fish' | 'ray' | 'jelly';
export type Decoration = 'rock' | 'plant';
export interface Animal {
  id: number;
  species: Species;
  position: Vec3;
  velocity: Vec3;
  size: number;
}
export interface Food {
  position: Vec3;
  age: number;
}
export interface OceanObject {
  id: number;
  kind: Decoration;
  position: Vec3;
  size: number;
}
export const OCEAN_LIMITS = {
  fish: 72,
  ray: 4,
  jelly: 4,
  food: 64,
  objects: 24,
} as const;
const DT = 1 / 60;
export class OceanLife {
  readonly animals: Animal[] = [];
  readonly food: Food[] = [];
  readonly objects: OceanObject[] = [];
  time = 0;
  eaten = 0;
  current = 0.45;
  private accumulator = 0;
  private nextId = 0;
  private readonly random: () => number;
  constructor(random: () => number) {
    this.random = random;
  }
  seedIfEmpty(): void {
    if (this.animals.length || this.objects.length) return;
    this.addAnimals('fish', 24);
    this.addAnimals('ray', 1);
    this.addAnimals('jelly', 1);
    for (let i = 0; i < 5; i++) this.addObject('rock');
    for (let i = 0; i < 8; i++) this.addObject('plant');
  }
  resetOcean(): void {
    this.animals.length = 0;
    this.food.length = 0;
    this.objects.length = 0;
    this.eaten = 0;
    this.seedIfEmpty();
  }
  addAnimals(species: Species, count = species === 'fish' ? 6 : 1): number {
    const capacity =
      OCEAN_LIMITS[species] -
      this.animals.filter((a) => a.species === species).length;
    const amount = Number.isFinite(count)
      ? clamp(Math.floor(count), 0, capacity)
      : 0;
    for (let i = 0; i < amount; i++) {
      const phase = this.random() * Math.PI * 2;
      this.animals.push({
        id: this.nextId++,
        species,
        position: vec(
          (this.random() - 0.5) * 8,
          (this.random() - 0.5) * 4,
          (this.random() - 0.5) * 5,
        ),
        velocity: vec(
          Math.cos(phase) * 0.7,
          (this.random() - 0.5) * 0.1,
          Math.sin(phase) * 0.7,
        ),
        size:
          species === 'fish'
            ? 0.8 + this.random() * 0.4
            : species === 'ray'
              ? 0.55 + this.random() * 0.25
              : 0.45 + this.random() * 0.15,
      });
    }
    return amount;
  }
  addObject(kind: Decoration): boolean {
    if (this.objects.length >= OCEAN_LIMITS.objects) return false;
    this.objects.push({
      id: this.nextId++,
      kind,
      position: vec(
        (this.random() - 0.5) * 10,
        -3.35,
        (this.random() - 0.5) * 5.4,
      ),
      size:
        kind === 'rock' ? 0.4 + this.random() * 0.6 : 0.7 + this.random() * 0.8,
    });
    return true;
  }
  feed(point: Vec3): number {
    if (![point.x, point.y, point.z].every(Number.isFinite)) return 0;
    const amount = Math.min(7, OCEAN_LIMITS.food - this.food.length);
    for (let i = 0; i < amount; i++)
      this.food.push({
        position: vec(
          clamp(point.x + (this.random() - 0.5) * 0.6, -5.5, 5.5),
          clamp(point.y + (this.random() - 0.5) * 0.4, -2.7, 2.7),
          clamp(point.z + (this.random() - 0.5) * 0.6, -3, 3),
        ),
        age: 0,
      });
    return amount;
  }
  advance(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    this.accumulator += Math.min(seconds, 0.1);
    while (this.accumulator + 1e-10 >= DT) {
      this.step();
      this.accumulator -= DT;
    }
  }
  private step(): void {
    this.time += DT;
    for (let i = this.food.length - 1; i >= 0; i--) {
      const f = this.food[i]!;
      f.age += DT;
      f.position.y = Math.max(-3.15, f.position.y - 0.14 * DT);
      f.position.x +=
        Math.sin(this.time * 0.6 + f.position.z) * this.current * 0.06 * DT;
      if (f.age > 20) this.food.splice(i, 1);
    }
    // Compute all accelerations from the same snapshot so array order does not
    // make alignment read a partly updated flock.
    const accelerations = this.animals.map((animal) => {
      const p = animal.position,
        v = animal.velocity;
      const a = vec(
        Math.sin(this.time * 0.21 + animal.id) * 0.25,
        Math.sin(this.time * 0.38 + animal.id * 1.7) * 0.08,
        Math.cos(this.time * 0.17 + animal.id) * 0.25,
      );
      if (animal.species === 'fish') {
        let neighbors = 0;
        const center = vec(),
          alignment = vec();
        for (const other of this.animals) {
          if (other === animal) continue;
          const d = distance(p, other.position);
          if (other.species === 'ray' && d < 1.8) {
            a.x += ((p.x - other.position.x) * 1.5) / (d + 0.1);
            a.y += ((p.y - other.position.y) * 1.5) / (d + 0.1);
            a.z += ((p.z - other.position.z) * 1.5) / (d + 0.1);
          }
          if (other.species !== 'fish' || d > 2.3) continue;
          neighbors++;
          center.x += other.position.x;
          center.y += other.position.y;
          center.z += other.position.z;
          alignment.x += other.velocity.x;
          alignment.y += other.velocity.y;
          alignment.z += other.velocity.z;
          if (d < 0.65) {
            const strength = 0.7 / Math.max(d * d, 0.025);
            a.x += (p.x - other.position.x) * strength;
            a.y += (p.y - other.position.y) * strength;
            a.z += (p.z - other.position.z) * strength;
          }
        }
        if (neighbors) {
          for (const axis of ['x', 'y', 'z'] as const)
            a[axis] +=
              (center[axis] / neighbors - p[axis]) * 0.28 +
              (alignment[axis] / neighbors - v[axis]) * 0.75;
        }
        let nearest: Food | undefined,
          nearestDistance = 5;
        for (const food of this.food) {
          const d = distance(p, food.position);
          if (d < nearestDistance) {
            nearest = food;
            nearestDistance = d;
          }
        }
        if (nearest) {
          for (const axis of ['x', 'y', 'z'] as const)
            a[axis] += (nearest.position[axis] - p[axis]) * 1.8;
        } else {
          a.y += (-0.45 - p.y) * 0.08;
        }
      } else if (animal.species === 'jelly') {
        a.x += (Math.sin(this.time * 0.19 + animal.id) * 2.5 - p.x) * 0.16;
        a.y += (0.6 + Math.sin(this.time * 0.7 + animal.id) * 0.8 - p.y) * 0.3;
        a.z += (Math.cos(this.time * 0.13 + animal.id) * 1.8 - p.z) * 0.16;
      } else {
        a.x += (Math.sin(this.time * 0.13 + animal.id) * 3.5 - p.x) * 0.15;
        a.y +=
          (-1.1 + Math.sin(this.time * 0.22 + animal.id) * 0.7 - p.y) * 0.3;
        a.z += (Math.cos(this.time * 0.13 + animal.id) * 2 - p.z) * 0.15;
      }
      for (const object of this.objects) {
        if (object.kind !== 'rock') continue;
        const d = distance(p, object.position);
        if (d < object.size + 1) {
          const strength = 2.5 / Math.max(d, 0.1);
          a.x += (p.x - object.position.x) * strength;
          a.y += (p.y - object.position.y) * strength;
          a.z += (p.z - object.position.z) * strength;
        }
      }
      a.x += Math.sin(this.time * 0.25 + p.z) * this.current * 0.12;
      for (const [axis, bound] of [
        ['x', 5.5],
        ['y', 2.8],
        ['z', 3.1],
      ] as const) {
        if (p[axis] > bound - 0.8) a[axis] -= (p[axis] - bound + 0.8) * 2.4;
        if (p[axis] < -bound + 0.8) a[axis] -= (p[axis] + bound - 0.8) * 2.4;
      }
      return a;
    });
    for (let i = 0; i < this.animals.length; i++) {
      const animal = this.animals[i]!,
        a = accelerations[i]!,
        v = animal.velocity,
        p = animal.position;
      for (const axis of ['x', 'y', 'z'] as const)
        v[axis] = (v[axis] + a[axis] * DT) * 0.997;
      const speed = Math.hypot(v.x, v.y, v.z),
        maximum =
          animal.species === 'fish'
            ? 1.65
            : animal.species === 'ray'
              ? 0.9
              : 0.3;
      if (speed > maximum) {
        v.x *= maximum / speed;
        v.y *= maximum / speed;
        v.z *= maximum / speed;
      }
      for (const [axis, bound] of [
        ['x', 5.8],
        ['y', 3],
        ['z', 3.4],
      ] as const) {
        p[axis] += v[axis] * DT;
        if (Math.abs(p[axis]) > bound) {
          p[axis] = clamp(p[axis], -bound, bound);
          v[axis] *= -0.7;
        }
      }
      if (animal.species === 'fish')
        for (let j = this.food.length - 1; j >= 0; j--) {
          if (distance(p, this.food[j]!.position) < 0.24) {
            this.food.splice(j, 1);
            this.eaten++;
          }
        }
    }
  }
}

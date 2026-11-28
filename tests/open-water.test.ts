import { describe, expect, it } from 'vitest';
import { OpenWater } from '../src/simulation/open-water';
import { distance, seededRandom, vec } from '../src/simulation/math';

describe('the selected open-water companions', () => {
  it('retains two finite poses, clearance and forward travel for a full loop', () => {
    const life = new OpenWater(seededRandom(47));
    const center = vec(0.2, 0.55, -0.1);
    const mantaPosition = life.manta.position;
    const sharkHeading = life.hammerhead.heading;
    for (let i = 0; i <= 720; i++) {
      const time = i / 10;
      life.sample(time, center);
      expect(life.manta.position).toBe(mantaPosition);
      expect(life.hammerhead.heading).toBe(sharkHeading);
      expect(
        distance(life.manta.position, life.hammerhead.position),
      ).toBeGreaterThan(4);
      for (const animal of [life.manta, life.hammerhead]) {
        expect(distance(animal.position, center)).toBeGreaterThan(2.9);
        expect(distance(animal.position, center)).toBeLessThan(5.3);
        expect(
          Math.hypot(animal.heading.x, animal.heading.y, animal.heading.z),
        ).toBeCloseTo(1, 12);
        expect(Object.values(animal.position).every(Number.isFinite)).toBe(
          true,
        );
      }
      const x = life.manta.position.x;
      const y = life.manta.position.y;
      const z = life.manta.position.z;
      const heading = { ...life.manta.heading };
      life.sample(time + 0.001, center);
      const p = life.manta.position;
      const alignment =
        (p.x - x) * heading.x + (p.y - y) * heading.y + (p.z - z) * heading.z;
      expect(alignment).toBeGreaterThan(0);
      expect(Math.hypot(p.x - x, p.y - y, p.z - z)).toBeLessThan(0.001);
    }
  });

  it('has the same pose after different render histories and ignores malformed samples', () => {
    const a = new OpenWater(seededRandom(9));
    const b = new OpenWater(seededRandom(9));
    const center = vec();
    for (let i = 0; i <= 600; i++) a.sample(i / 60, center);
    b.sample(10, center);
    expect(a.manta).toEqual(b.manta);
    expect(a.hammerhead).toEqual(b.hammerhead);
    const before = JSON.stringify(a);
    for (const time of [NaN, Infinity, -1]) a.sample(time, center);
    a.sample(11, vec(NaN, 0, 0));
    expect(JSON.stringify(a)).toBe(before);
  });
});

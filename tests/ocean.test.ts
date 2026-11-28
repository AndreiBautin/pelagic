import { describe, it, expect } from 'vitest';
import { OceanLife, OCEAN_LIMITS } from '../src/simulation/ocean';
import { seededRandom } from '../src/simulation/math';
const create = () => {
  const ocean = new OceanLife(seededRandom(41));
  ocean.seedIfEmpty();
  return ocean;
};
describe('ocean life', () => {
  it('seeds once and preserves visitor additions', () => {
    const ocean = create();
    expect(ocean.animals.filter((a) => a.species === 'fish')).toHaveLength(6);
    expect(ocean.animals.filter((a) => a.species === 'ray')).toHaveLength(1);
    expect(ocean.animals.filter((a) => a.species === 'jelly')).toHaveLength(1);
    expect(ocean.objects).toHaveLength(0);
    ocean.addAnimals('ray');
    const length = ocean.animals.length;
    ocean.seedIfEmpty();
    expect(ocean.animals).toHaveLength(length);
  });
  it('keeps the same state at different render rates', () => {
    const a = create(),
      b = create();
    for (let i = 0; i < 180; i++) a.advance(1 / 60);
    for (let i = 0; i < 90; i++) b.advance(1 / 30);
    expect(a.animals).toEqual(b.animals);
  });
  it('bounds animals, food and decoration allocations', () => {
    const ocean = create();
    ocean.addAnimals('fish', 10000);
    ocean.addAnimals('ray', 10000);
    ocean.addAnimals('jelly', 10000);
    for (let i = 0; i < 100; i++) {
      ocean.feed({ x: 99, y: 99, z: 99 });
      ocean.addObject('rock');
    }
    expect(ocean.animals.filter((a) => a.species === 'fish')).toHaveLength(
      OCEAN_LIMITS.fish,
    );
    expect(ocean.animals).toHaveLength(80);
    expect(ocean.food).toHaveLength(64);
    expect(ocean.objects).toHaveLength(24);
    expect(ocean.feed({ x: NaN, y: 0, z: 0 })).toBe(0);
    expect(ocean.addAnimals('fish', NaN)).toBe(0);
  });
  it('consumes food and eventually expires uneaten pellets', () => {
    const ocean = new OceanLife(seededRandom(2));
    ocean.addAnimals('fish', 1);
    const fish = ocean.animals[0]!;
    ocean.feed(fish.position);
    for (let i = 0; i < 180; i++) ocean.advance(1 / 60);
    expect(ocean.eaten).toBeGreaterThan(0);
    ocean.animals.length = 0;
    for (let i = 0; i < 1300; i++) ocean.advance(1 / 60);
    expect(ocean.food).toHaveLength(0);
  });
  it('keeps finite positions inside the tank under sustained current', () => {
    const ocean = create();
    ocean.current = 1.5;
    for (let i = 0; i < 1800; i++) ocean.advance(1 / 60);
    for (const a of ocean.animals) {
      expect(Object.values(a.position).every(Number.isFinite)).toBe(true);
      expect(Math.abs(a.position.x)).toBeLessThanOrEqual(5.8);
      expect(Math.abs(a.position.y)).toBeLessThanOrEqual(3);
      expect(Math.abs(a.position.z)).toBeLessThanOrEqual(3.4);
    }
  });
  it('caps resumed-tab work and explicitly resets only the session ocean', () => {
    const ocean = create();
    ocean.advance(999);
    expect(ocean.time).toBeLessThan(0.11);
    ocean.addAnimals('fish', 20);
    ocean.resetOcean();
    expect(ocean.animals).toHaveLength(8);
    expect(ocean.objects).toHaveLength(0);
  });
});

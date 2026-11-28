import { describe, it, expect } from 'vitest';
import { Creature, RIPPLE_SPEED } from '../src/simulation/creature';
import {
  seededRandom,
  distance,
  bellPoint,
  contraction,
} from '../src/simulation/math';
import { AdaptiveQuality } from '../src/simulation/quality';
const create = () => new Creature(seededRandom(42), 8);
describe('creature simulation', () => {
  it('widens the hero and its actual roots together throughout contraction', () => {
    const hero = new Creature(seededRandom(70421), 64, 1.32);
    const original = new Creature(seededRandom(70421), 64);
    for (let step = 0; step < 360; step++) {
      hero.advance(1 / 90);
      original.advance(1 / 90);
      expect(hero.scale.x).toBeCloseTo(original.scale.x * 1.32, 12);
      expect(hero.scale.z).toBeCloseTo(original.scale.z * 1.32, 12);
      expect(hero.scale.y).toBe(original.scale.y);
      for (const filament of hero.filaments) {
        expect(filament.points[0]).toEqual(
          hero.anchor(filament.angle, filament.oral),
        );
      }
    }
  });
  it('keeps the 68-chain hero finite and attached through sustained motion', () => {
    const creature = new Creature(seededRandom(70421), 64);
    creature.current = 1.2;
    for (let i = 0; i < 240; i++) creature.advance(1 / 60);
    expect(creature.filaments).toHaveLength(68);
    for (const filament of creature.filaments) {
      expect(
        distance(
          filament.points[0]!,
          creature.anchor(filament.angle, filament.oral),
        ),
      ).toBeLessThan(1e-8);
      for (const point of filament.points)
        expect([point.x, point.y, point.z].every(Number.isFinite)).toBe(true);
    }
  });
  it('produces identical state at different render rates', () => {
    const a = create(),
      b = create();
    for (let i = 0; i < 120; i++) a.advance(1 / 60);
    for (let i = 0; i < 60; i++) b.advance(1 / 30);
    expect(a.position).toEqual(b.position);
    expect(a.filaments).toEqual(b.filaments);
  });
  it('keeps attachment points exact and constraints bounded under strong currents', () => {
    const c = create();
    c.current = 1.5;
    c.attract({ x: 2, y: 1, z: 0 });
    for (let i = 0; i < 1800; i++) c.advance(1 / 90);
    for (const f of c.filaments) {
      expect(f.points[0]).toEqual(c.anchor(f.angle, f.oral));
      const segment = f.length / (f.points.length - 1);
      for (let j = 1; j < f.points.length; j++) {
        expect(Object.values(f.points[j]!).every(Number.isFinite)).toBe(true);
        expect(distance(f.points[j - 1]!, f.points[j]!)).toBeLessThan(
          segment * 1.18,
        );
      }
    }
  });
  it('waits for the ripple to arrive and responds once', () => {
    const c = create();
    const origin = {
      x: c.position.x + RIPPLE_SPEED,
      y: c.position.y,
      z: c.position.z,
    };
    c.pulse(origin);
    c.advance(0.1);
    expect(c.responses).toBe(0);
    for (let i = 0; i < 10; i++) c.advance(0.1);
    expect(c.responses).toBe(1);
    for (let i = 0; i < 50; i++) c.advance(0.1);
    expect(c.responses).toBe(1);
    expect(c.ripples).toHaveLength(0);
  });
  it('bounds event allocation, target and resumed-tab time', () => {
    const c = create();
    for (let i = 0; i < 100; i++) c.pulse(c.position);
    expect(c.ripples).toHaveLength(8);
    c.attract({ x: 500, y: -400, z: 2 });
    expect(c.target).toEqual({ x: 2.6, y: 0.1, z: 1 });
    c.advance(3600);
    expect(c.time).toBeLessThan(0.11);
    const t = c.time;
    c.advance(NaN);
    c.advance(-3);
    expect(c.time).toBe(t);
    expect(c.pulse({ x: NaN, y: 0, z: 0 })).toBe(false);
  });
  it('follows the light without teleporting', () => {
    const c = create();
    c.attract({ x: 2, y: 1, z: 0 });
    c.advance(1 / 60);
    expect(c.position.x).toBeGreaterThan(0);
    expect(c.position.x).toBeLessThan(0.01);
    for (let i = 0; i < 600; i++) c.advance(1 / 60);
    expect(c.position.x).toBeCloseTo(2, 1);
  });
});
describe('visual geometry', () => {
  it('closes the bell seam and keeps the crown and rim at intended coordinates', () => {
    expect(bellPoint(0, 0)).toEqual({ x: 0, y: 1.1, z: 0 });
    expect(distance(bellPoint(0, 1), bellPoint(Math.PI * 2, 1))).toBeLessThan(
      1e-10,
    );
    expect(bellPoint(0, 1).y).toBeCloseTo(0.1177273906, 5);
  });
  it('keeps contraction within physical scale bounds', () => {
    for (let i = 0; i < 1000; i++)
      expect(contraction(i * 0.1)).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 1000; i++)
      expect(contraction(i * 0.1)).toBeLessThanOrEqual(1);
  });
});
describe('adaptive quality', () => {
  it('ignores startup and hidden-tab stalls, then reduces resolution under sustained load', () => {
    const q = new AdaptiveQuality(1.5);
    for (let i = 0; i < 120; i++) q.sample(40);
    expect(q.ratio).toBe(1.5);
    q.sample(9000);
    q.sample(NaN);
    for (let i = 0; i < 180; i++) q.sample(35);
    expect(q.ratio).toBeCloseTo(1.2);
    for (let i = 0; i < 3600; i++) q.sample(35);
    expect(q.ratio).toBe(0.65);
  });
  it('recovers within the device ceiling', () => {
    const q = new AdaptiveQuality(1);
    for (let i = 0; i < 300; i++) q.sample(35);
    for (let i = 0; i < 1800; i++) q.sample(16);
    expect(q.ratio).toBe(1);
  });
});

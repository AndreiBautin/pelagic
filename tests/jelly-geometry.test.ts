import { describe, expect, it } from 'vitest';
import { bellPoint } from '../src/simulation/math';
import {
  marginRing,
  radialCanals,
  scallopedBell,
  supportingFilaments,
} from '../src/render/jelly-geometry';

function radiusAt(positions: Float32Array, vertex: number): number {
  return Math.hypot(positions[vertex * 3]!, positions[vertex * 3 + 2]!);
}

describe('supporting jellyfish geometry', () => {
  it('builds a scalloped cap from the hero bell with in-range triangles', () => {
    const bell = scallopedBell(32, 4);
    expect(bell.positions.length / 3).toBe(33 * 5);
    const apex = bellPoint(0, 0);
    expect(bell.positions[0]).toBeCloseTo(apex.x);
    expect(bell.positions[1]).toBeCloseTo(apex.y);
    const rimRadii = Array.from({ length: 32 }, (_, i) =>
      radiusAt(bell.positions, 4 * 33 + i),
    );
    expect(Math.max(...rimRadii) - Math.min(...rimRadii)).toBeGreaterThan(0.01);
    expect(bell.positions[1]).toBeGreaterThan(bell.positions[4 * 33 * 3 + 1]!);
    for (const index of bell.indices)
      expect(index).toBeLessThan(bell.positions.length / 3);
  });

  it('hangs thin tentacles from the rim and wider oral arms inside the bell', () => {
    const filaments = supportingFilaments();
    expect(filaments.filter((filament) => !filament.oral)).toHaveLength(8);
    expect(filaments.filter((filament) => filament.oral)).toHaveLength(4);
    const marginal = filaments[0]!;
    const oral = filaments.find((filament) => filament.oral)!;
    const rim = bellPoint(0, 0.98);
    expect(marginal.positions[0]).toBeCloseTo(rim.x, 1);
    expect(marginal.positions[2]).toBeCloseTo(rim.z, 1);
    const end = (22 - 1) * 5;
    expect(
      marginal.positions[1]! - marginal.positions[end * 3 + 1]!,
    ).toBeGreaterThan(1.2);
    const span = (mesh: typeof marginal, sides: number) => {
      let max = 0;
      for (let s = 0; s < sides; s++) {
        const dx = mesh.positions[s * 3]! - mesh.positions[0]!;
        const dz = mesh.positions[s * 3 + 2]! - mesh.positions[2]!;
        max = Math.max(max, Math.hypot(dx, dz));
      }
      return max;
    };
    expect(span(oral, 6)).toBeGreaterThan(span(marginal, 5) * 2);
    for (const filament of filaments) {
      expect(filament.positions.length).toBeLessThan(20_000);
      for (const index of filament.indices)
        expect(index).toBeLessThan(filament.positions.length / 3);
      expect(filament.along[0]).toBe(0);
      expect(filament.along[filament.along.length - 1]).toBe(1);
    }
  });

  it('closes the margin on the scalloped rim and keeps canals inside the bell', () => {
    const ring = marginRing(32);
    expect(ring.positions.length / 3).toBe(32 * 6);
    const first = bellPoint(0, 0.99);
    expect(ring.positions[1]).toBeCloseTo(first.y, 1);
    const canals = radialCanals(8);
    let maxRadius = 0;
    for (let i = 0; i < canals.positions.length; i += 3)
      maxRadius = Math.max(
        maxRadius,
        Math.hypot(canals.positions[i]!, canals.positions[i + 2]!),
      );
    expect(maxRadius).toBeLessThan(1.2);
    for (const index of canals.indices)
      expect(index).toBeLessThan(canals.positions.length / 3);
  });
});

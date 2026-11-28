import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Creature } from '../src/simulation/creature';
import { seededRandom } from '../src/simulation/math';
import {
  filamentBudget,
  planFilaments,
  JellyfishFilaments,
  type FilamentSpan,
  type FilamentUniforms,
} from '../src/render/jellyfish-filaments';

const uniforms = (): FilamentUniforms => ({
  uTime: { value: 0 },
  uGlow: { value: 1 },
  uPulseAge: { value: 0.8 },
  uTint: { value: new THREE.Color(0.12, 0.72, 1) },
  uPixelRatio: { value: 1 },
});

function positionsOf(root: THREE.Group, child: number): Float32Array {
  const mesh = root.children[child] as THREE.Mesh;
  return mesh.geometry.getAttribute('position').array as Float32Array;
}

function average(
  positions: Float32Array,
  span: FilamentSpan,
  sample: number,
): [number, number, number] {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let s = 0; s < span.lanes; s++) {
    const vertex = span.vertexStart + sample * span.lanes + s;
    x += positions[vertex * 3]!;
    y += positions[vertex * 3 + 1]!;
    z += positions[vertex * 3 + 2]!;
  }
  return [x / span.lanes, y / span.lanes, z / span.lanes];
}

describe('hero jellyfish filaments', () => {
  it('stays inside the vertex and draw-call budget for 64 marginal chains', () => {
    const creature = new Creature(seededRandom(4), 64);
    const plan = planFilaments(creature.filaments, seededRandom(9));
    const budget = filamentBudget(plan);
    expect(
      creature.filaments.filter((filament) => !filament.oral),
    ).toHaveLength(64);
    expect(creature.filaments.filter((filament) => filament.oral)).toHaveLength(
      4,
    );
    expect(plan.oral.spans.filter((span) => span.kind === 2)).toHaveLength(4);
    expect(plan.oral.spans.some((span) => span.kind === 4)).toBe(true);
    expect(budget.vertices).toBeLessThan(120_000);
    expect(budget.drawCalls).toBeLessThan(15);
    expect(budget.vertices).toBeGreaterThan(40_000);
  });

  it('anchors every chain in world space and follows the live simulation', () => {
    const creature = new Creature(seededRandom(4), 64);
    const plan = planFilaments(creature.filaments, seededRandom(9));
    const view = new JellyfishFilaments(creature, uniforms(), seededRandom(9));
    expect(view.root.position.lengthSq()).toBe(0);
    expect(view.root.scale.x).toBe(1);
    expect(view.root.children.length).toBe(plan.beads.length > 0 ? 3 : 2);
    const threads = positionsOf(view.root, 0);
    const oral = positionsOf(view.root, 1);
    for (const span of plan.threads.spans) {
      const point = creature.filaments[span.filament]!.points[0]!;
      const [x, y, z] = average(threads, span, 0);
      expect(x).toBeCloseTo(point.x, 4);
      expect(y).toBeCloseTo(point.y, 4);
      expect(z).toBeCloseTo(point.z, 4);
    }
    for (const span of plan.oral.spans.filter((item) => item.kind === 2)) {
      const point = creature.filaments[span.filament]!.points[0]!;
      const vertex = span.vertexStart + (span.lanes - 1) / 2;
      expect(oral[vertex * 3]).toBeCloseTo(point.x, 5);
      expect(oral[vertex * 3 + 1]).toBeCloseTo(point.y, 5);
      expect(oral[vertex * 3 + 2]).toBeCloseTo(point.z, 5);
    }
    for (const geometry of [threads, oral]) {
      for (let i = 0; i < geometry.length; i++)
        if (!Number.isFinite(geometry[i])) throw new Error('non-finite vertex');
    }
    const index = (view.root.children[0] as THREE.Mesh).geometry.getIndex()!;
    for (let i = 0; i < index.count; i++)
      expect(index.getX(i)).toBeLessThan(threads.length / 3);

    const moved = creature.filaments[0]!.points[20]!;
    moved.x += 3;
    view.update(creature.time);
    const span = plan.threads.spans.find((item) => item.filament === 0)!;
    const [x] = average(positionsOf(view.root, 0), span, 20);
    expect(x).toBeCloseTo(moved.x, 4);

    creature.advance(0.75);
    view.update(creature.time);
    const anchor = creature.filaments[0]!.points[0]!;
    const [ax, ay, az] = average(positionsOf(view.root, 0), span, 0);
    expect(ax).toBeCloseTo(anchor.x, 4);
    expect(ay).toBeCloseTo(anchor.y, 4);
    expect(az).toBeCloseTo(anchor.z, 4);
    for (const child of [0, 1]) {
      const values = positionsOf(view.root, child);
      for (let i = 0; i < values.length; i++)
        if (!Number.isFinite(values[i])) throw new Error('non-finite vertex');
    }
  });

  it('sizes itself from the creature it is given', () => {
    const small = new Creature(seededRandom(2), 6);
    const large = new Creature(seededRandom(2), 64);
    const smallPlan = planFilaments(small.filaments, seededRandom(1));
    const largePlan = planFilaments(large.filaments, seededRandom(1));
    expect(small.filaments).toHaveLength(10);
    expect(filamentBudget(smallPlan).vertices).toBeLessThan(
      filamentBudget(largePlan).vertices,
    );
    const view = new JellyfishFilaments(small, uniforms(), seededRandom(1));
    expect(
      (view.root.children[0] as THREE.Mesh).geometry.getAttribute('position')
        .count,
    ).toBe(smallPlan.threads.vertexCount);
  });
});

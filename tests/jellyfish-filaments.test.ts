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
    expect(plan.oral.spans.some((span) => span.kind === 4)).toBe(false);
    expect(plan.motes.count).toBeGreaterThan(2_000);
    expect(plan.motes.count).toBeLessThan(20_000);
    expect(budget.vertices).toBeLessThan(120_000);
    expect(budget.drawCalls).toBeLessThan(8);
    expect(budget.vertices).toBeGreaterThan(40_000);
  });

  it('anchors every chain in world space and follows the live simulation', () => {
    const creature = new Creature(seededRandom(4), 64);
    const plan = planFilaments(creature.filaments, seededRandom(9));
    const view = new JellyfishFilaments(creature, uniforms(), seededRandom(9));
    expect(view.root.position.lengthSq()).toBe(0);
    expect(view.root.scale.x).toBe(1);
    expect(view.root.children.length).toBe(budgetDraws(plan));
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

  it('keeps ribbons asymmetric, threads fine, and motes on the chains', () => {
    const creature = new Creature(seededRandom(4), 64);
    const plan = planFilaments(creature.filaments, seededRandom(9));
    const shared = uniforms();
    const view = new JellyfishFilaments(creature, shared, seededRandom(9));
    const ribbon = plan.oral.spans.find((span) => span.kind === 2)!;
    const oral = positionsOf(view.root, 1);
    const mid = Math.floor(ribbon.samples / 2);
    const center =
      ribbon.vertexStart + mid * ribbon.lanes + (ribbon.lanes - 1) / 2;
    const edge = (lane: number) => {
      const vertex = ribbon.vertexStart + mid * ribbon.lanes + lane;
      return Math.hypot(
        oral[vertex * 3]! - oral[center * 3]!,
        oral[vertex * 3 + 1]! - oral[center * 3 + 1]!,
        oral[vertex * 3 + 2]! - oral[center * 3 + 2]!,
      );
    };
    expect(Math.abs(edge(0) - edge(ribbon.lanes - 1))).toBeGreaterThan(0.02);
    expect(edge(ribbon.lanes - 1)).toBeLessThan(0.45);

    const thread = plan.threads.spans.find((span) => span.filament === 0)!;
    const threads = positionsOf(view.root, 0);
    const root = creature.filaments[0]!.points[0]!;
    const hair = thread.vertexStart;
    expect(
      Math.hypot(
        threads[hair * 3]! - root.x,
        threads[hair * 3 + 1]! - root.y,
        threads[hair * 3 + 2]! - root.z,
      ),
    ).toBeLessThan(0.004);

    const points = view.root.children.find(
      (child) => child.type === 'Points',
    ) as THREE.Points;
    const material = points.material as THREE.ShaderMaterial;
    expect(material.uniforms.uPixelRatio).toBe(shared.uPixelRatio);
    expect(material.uniforms.uPulseAge).toBe(shared.uPulseAge);
    expect(material.premultipliedAlpha).toBe(true);
    expect(material.forceSinglePass).toBe(true);
    const cloud = points.geometry.getAttribute('position')
      .array as Float32Array;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < cloud.length; i += 3) {
      const x = cloud[i]!;
      const y = cloud[i + 1]!;
      const z = cloud[i + 2]!;
      expect(Number.isFinite(x + y + z)).toBe(true);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      let near = false;
      for (const filament of creature.filaments) {
        for (const point of filament.points) {
          if (Math.hypot(x - point.x, y - point.y, z - point.z) <= 0.45) {
            near = true;
            break;
          }
        }
        if (near) break;
      }
      expect(near).toBe(true);
    }
    expect(maxY - minY).toBeGreaterThan(1);
  });

  it('uploads mote gains only when a broken chain changes visibility', () => {
    const creature = new Creature(seededRandom(4), 2);
    const view = new JellyfishFilaments(creature, uniforms(), seededRandom(9));
    const points = view.root.children.find(
      (child) => child.type === 'Points',
    ) as THREE.Points;
    const gains = points.geometry.getAttribute('gain') as THREE.BufferAttribute;
    const originalVersion = gains.version;
    view.update(1);
    expect(gains.version).toBe(originalVersion);
    const point = creature.filaments[0]!.points[1]!;
    const x = point.x;
    point.x = NaN;
    view.update(2);
    expect(gains.version).toBe(originalVersion + 1);
    point.x = x;
    view.update(3);
    expect(gains.version).toBe(originalVersion + 2);
    view.update(4);
    expect(gains.version).toBe(originalVersion + 2);
  });

  it('repeats from the same seed and reuses its buffers', () => {
    const firstCreature = new Creature(seededRandom(4), 64);
    const secondCreature = new Creature(seededRandom(4), 64);
    const first = new JellyfishFilaments(
      firstCreature,
      uniforms(),
      seededRandom(9),
    );
    const second = new JellyfishFilaments(
      secondCreature,
      uniforms(),
      seededRandom(9),
    );
    for (const child of [0, 1, 2]) {
      const a = positionsOf(first.root, child);
      const b = positionsOf(second.root, child);
      expect(Array.from(a)).toEqual(Array.from(b));
    }
    const held = positionsOf(first.root, 2);
    firstCreature.advance(0.2);
    first.update(firstCreature.time);
    expect(positionsOf(first.root, 2)).toBe(held);
    for (let i = 0; i < held.length; i++)
      expect(Number.isFinite(held[i])).toBe(true);
  });

  it('emits nothing stale or infinite for empty, short, or broken chains', () => {
    const creature = new Creature(seededRandom(3), 4);
    creature.filaments.forEach((filament, index) => {
      if (index === 0) filament.points = filament.points.slice(0, 1);
      else if (index === 1) filament.points = filament.points.slice(0, 2);
      else filament.points = [];
    });
    const plan = planFilaments(creature.filaments, seededRandom(1));
    expect(plan.threads.vertexCount).toBeGreaterThan(0);
    expect(plan.oral.vertexCount).toBe(0);
    expect(plan.motes.count).toBeGreaterThan(0);
    expect(plan.motes.count).toBeLessThan(20_000);
    const view = new JellyfishFilaments(creature, uniforms(), seededRandom(1));
    const broken = creature.filaments[1]!.points[1]!;
    broken.x = Number.POSITIVE_INFINITY;
    broken.y = Number.NaN;
    view.update(creature.time);
    for (const child of view.root.children) {
      const values = (child as THREE.Mesh).geometry.getAttribute('position')
        .array as Float32Array;
      for (let i = 0; i < values.length; i++)
        expect(Number.isFinite(values[i])).toBe(true);
    }
    const cleared = new Creature(seededRandom(3), 2);
    cleared.filaments.forEach((filament) => {
      filament.points = [];
    });
    const empty = new JellyfishFilaments(cleared, uniforms(), seededRandom(1));
    expect(empty.root.children).toHaveLength(0);
    empty.update(3);
    expect(empty.root.children).toHaveLength(0);
  });
});

function budgetDraws(plan: ReturnType<typeof planFilaments>): number {
  return (
    (plan.threads.vertexCount > 0 ? 1 : 0) +
    (plan.oral.vertexCount > 0 ? 1 : 0) +
    (plan.motes.count > 0 ? 1 : 0)
  );
}

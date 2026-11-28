import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bellPoint, seededRandom } from '../src/simulation/math';
import {
  RIM_T,
  exumbrella,
  mesoglea,
  skirtPoint,
} from '../src/render/jellyfish-bell-geometry';
import {
  BLOOM_BUDGET,
  BLOOM_COUNT,
  BLOOM_LAYER,
  buildBloomCloud,
  canalAngle,
  skirtEdge,
} from '../src/render/jellyfish-bloom-geometry';
import {
  bloomFragment,
  bloomVertex,
} from '../src/render/jellyfish-bloom-shaders';
import { BELL_RENDER_ORDER, JellyfishBell } from '../src/render/jellyfish-bell';

const uniforms = () => ({
  uTime: { value: 0 },
  uGlow: { value: 1 },
  uPulseAge: { value: 100 },
  uTint: { value: new THREE.Color(0.12, 0.72, 1) },
  uPixelRatio: { value: 1 },
  uViewportHeight: { value: 1080 },
});
const shape = { lobePhase: 0.21 };
const cloud = buildBloomCloud(41.7, shape);
const layerOf = (i: number) => cloud.bloom[i * 4 + 2]!;
const pointOf = (i: number) => ({
  x: cloud.positions[i * 3]!,
  y: cloud.positions[i * 3 + 1]!,
  z: cloud.positions[i * 3 + 2]!,
});
const indicesOf = (layer: number) =>
  Array.from({ length: cloud.count }, (_, i) => i).filter(
    (i) => layerOf(i) === layer,
  );
const pointsOf = (bell: JellyfishBell): THREE.Points[] => {
  const found: THREE.Points[] = [];
  bell.root.traverse((o) => {
    if (o instanceof THREE.Points) found.push(o);
  });
  return found;
};

describe('SPECTRAL BLOOM point cloud', () => {
  it('fills exactly its bounded budget with finite, well-formed data', () => {
    expect(BLOOM_COUNT).toBeGreaterThanOrEqual(16_000);
    expect(BLOOM_COUNT).toBeLessThanOrEqual(24_000);
    expect(cloud.count).toBe(BLOOM_COUNT);
    for (const [name, layer] of Object.entries(BLOOM_LAYER))
      expect(indicesOf(layer).length).toBe(
        BLOOM_BUDGET[name as keyof typeof BLOOM_BUDGET],
      );
    let bad = 0;
    for (let i = 0; i < cloud.count; i++) {
      const p = pointOf(i),
        n = Math.hypot(
          cloud.normals[i * 3]!,
          cloud.normals[i * 3 + 1]!,
          cloud.normals[i * 3 + 2]!,
        ),
        u = cloud.bloom[i * 4]!,
        r = cloud.bloom[i * 4 + 3]!;
      if (
        !Number.isFinite(p.x + p.y + p.z) ||
        Math.abs(n - 1) > 1e-3 ||
        !(u >= 0 && u < 1) ||
        !(r >= 0 && r < 1)
      )
        bad++;
    }
    expect(bad).toBe(0);
  });

  it('is deterministic per seed and individual between seeds', () => {
    const again = buildBloomCloud(41.7, shape),
      other = buildBloomCloud(12.3, shape);
    expect(Array.from(again.positions)).toEqual(Array.from(cloud.positions));
    expect(Array.from(again.bloom)).toEqual(Array.from(cloud.bloom));
    expect(Array.from(other.positions.slice(0, 300))).not.toEqual(
      Array.from(cloud.positions.slice(0, 300)),
    );
  });

  it('samples the shared bell surfaces in the same local coordinates', () => {
    const tau = Math.PI * 2;
    let worst = 0;
    for (const layer of [
      BLOOM_LAYER.shell,
      BLOOM_LAYER.volume,
      BLOOM_LAYER.canals,
      BLOOM_LAYER.rim,
    ])
      for (const i of indicesOf(layer).slice(0, 400)) {
        const a = cloud.bloom[i * 4]! * tau,
          t = cloud.bloom[i * 4 + 1]!,
          p = pointOf(i),
          outer = exumbrella(a, t, shape);
        // Within the mesoglea between lens and lining (float32 slack).
        const gap = Math.hypot(p.x - outer.x, p.y - outer.y, p.z - outer.z);
        worst = Math.max(worst, gap - mesoglea(t));
      }
    expect(worst).toBeLessThan(1e-5);
    for (const i of indicesOf(BLOOM_LAYER.skirt).slice(0, 400)) {
      const a = cloud.bloom[i * 4]! * tau,
        s = cloud.bloom[i * 4 + 1]!,
        p = pointOf(i),
        q = skirtPoint(a, s, shape);
      expect(s).toBeLessThanOrEqual(skirtEdge(a) + 1e-6);
      expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeLessThan(1e-5);
    }
    // Nothing is placed beyond the widest rim plus the skirt's reach.
    const rim = Math.hypot(bellPoint(0, RIM_T).x, bellPoint(0, RIM_T).z);
    for (let i = 0; i < cloud.count; i++) {
      const p = pointOf(i);
      expect(Math.hypot(p.x, p.z)).toBeLessThan(rim * 1.12);
    }
  });

  it('concentrates light at the circumference with nonuniform density', () => {
    const body = [
      ...indicesOf(BLOOM_LAYER.shell),
      ...indicesOf(BLOOM_LAYER.rim),
    ];
    const outer = body.filter((i) => cloud.bloom[i * 4 + 1]! > 0.78).length;
    // The outer fifth of t holds well over a fifth of the shell and rim.
    expect(outer / body.length).toBeGreaterThan(0.45);
    // Angular density varies more than independent sampling would.
    const bins = new Array<number>(64).fill(0);
    for (const i of body) bins[Math.floor(cloud.bloom[i * 4]! * 64)]!++;
    const mean = body.length / 64,
      variance = bins.reduce((s, b) => s + (b - mean) ** 2, 0) / 64;
    expect(variance).toBeGreaterThan(mean * 2);
  });

  it('keeps the canal skeleton on the branching canal tree', () => {
    expect(canalAngle(0.3, 0)).toBeCloseTo(0, 1);
    const tau = Math.PI * 2;
    let near = 0;
    const canals = indicesOf(BLOOM_LAYER.canals);
    for (const i of canals) {
      const a = cloud.bloom[i * 4]! * tau,
        t = cloud.bloom[i * 4 + 1]!,
        level = t < 0.46 ? 8 : t < 0.645 ? 16 : t < 0.82 ? 32 : 64,
        phase = ((a + tau / 16) / tau) * level;
      if (Math.abs(phase - Math.floor(phase) - 0.5) < 0.3) near++;
    }
    expect(near / canals.length).toBeGreaterThan(0.75);
  });
});

describe('SPECTRAL BLOOM in the bell', () => {
  it('adds one bounded additive draw sharing the owner uniforms', () => {
    const owned = uniforms(),
      bell = new JellyfishBell(owned, seededRandom(9));
    const points = pointsOf(bell);
    expect(points).toHaveLength(1);
    const [bloom] = points;
    const material = bloom!.material as THREE.ShaderMaterial;
    expect(material.blending).toBe(THREE.AdditiveBlending);
    expect(material.depthWrite).toBe(false);
    expect(material.transparent).toBe(true);
    for (const key of [
      'uTime',
      'uGlow',
      'uPulseAge',
      'uTint',
      'uPixelRatio',
      'uViewportHeight',
    ] as const)
      expect(material.uniforms[key]).toBe(owned[key]);
    expect(bloom!.renderOrder).toBe(BELL_RENDER_ORDER.bloom);
    expect(bloom!.geometry.getAttribute('position').count).toBe(BLOOM_COUNT);
    let drawables = 0;
    bell.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) drawables++;
    });
    expect(drawables).toBeLessThanOrEqual(6);
    // The bounding sphere covers the cloud plus its animated drift.
    const sphere = bloom!.geometry.boundingSphere!;
    expect(sphere.radius).toBeGreaterThan(1.4);
  });

  it('consumes exactly the same caller randomness as before', () => {
    let calls = 0;
    const random = seededRandom(5);
    new JellyfishBell(uniforms(), () => {
      calls++;
      return random();
    });
    // lobePhase, seed and four gonad phases: downstream builders keep their
    // sequences.
    expect(calls).toBe(6);
  });

  it('builds the bell cloud identically for a seed', () => {
    const a = pointsOf(new JellyfishBell(uniforms(), seededRandom(12)))[0]!,
      b = pointsOf(new JellyfishBell(uniforms(), seededRandom(12)))[0]!;
    expect(Array.from(a.geometry.getAttribute('aBloom').array)).toEqual(
      Array.from(b.geometry.getAttribute('aBloom').array),
    );
  });

  it('links shader attributes and varyings without textures', () => {
    for (const name of ['aBloom', 'normal', 'position'])
      expect(bloomVertex).toContain(name);
    for (const line of bloomFragment.matchAll(/varying\s+\w+\s+(\w+);/g))
      expect(bloomVertex).toContain(`varying vec3 ${line[1]}`);
    expect(bloomVertex + bloomFragment).not.toMatch(/sampler|texture/);
    expect(bloomVertex).toContain('uPulseAge');
    expect(bloomVertex).toContain('gl_PointSize');
  });
});

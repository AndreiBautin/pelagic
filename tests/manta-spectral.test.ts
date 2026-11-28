import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { seededRandom } from '../src/simulation/math';
import {
  EYE_RADII,
  REFERENCE_SHAPE,
  discPoint,
  eyeCenter,
  tailCenter,
  tailRadius,
  wingWave,
} from '../src/render/manta-geometry';
import {
  CLOUD_BUDGET,
  CLOUD_COUNT,
  CLOUD_LAYER,
  buildSpectralCloud,
  discThickness,
} from '../src/render/manta-spectral-geometry';
import {
  TAIL_CHUNK,
  WAVE_CHUNK,
  skinVertex,
  tailVertex,
} from '../src/render/manta-shaders';
import { cloudVertex } from '../src/render/manta-spectral-shaders';
import {
  MANTA_RANDOM_DRAWS,
  MANTA_RENDER_ORDER,
  MantaRay,
} from '../src/render/manta';

const shape = REFERENCE_SHAPE;
const cloud = buildSpectralCloud(31.4, shape);
const TAU = Math.PI * 2;
const layerOf = (i: number) => cloud.cloud[i * 4]!;
const pointOf = (i: number) =>
  new THREE.Vector3(
    cloud.positions[i * 3]!,
    cloud.positions[i * 3 + 1]!,
    cloud.positions[i * 3 + 2]!,
  );
const indicesOf = (layer: number) =>
  Array.from({ length: cloud.count }, (_, i) => i).filter(
    (i) => layerOf(i) === layer,
  );
const thetaOf = (xi: number, dorsal: boolean) => {
  const t = Math.acos(1 - 2 * xi);
  return dorsal ? t : TAU - t;
};
const uniforms = () => ({
  uTime: { value: 2 },
  uGlow: { value: 1 },
  uPulseAge: { value: 100 },
  uTint: { value: new THREE.Color(0.12, 0.72, 0.94) },
  uPixelRatio: { value: 1.5 },
  uViewportHeight: { value: 820 },
});
const cloudOf = (manta: MantaRay): THREE.Points => {
  let found: THREE.Points | undefined;
  manta.root.traverse((o) => {
    if (o instanceof THREE.Points) found = o;
  });
  return found!;
};

describe('manta spectral cloud', () => {
  it('fills a dense, bounded budget with finite, well-formed points', () => {
    expect(CLOUD_COUNT).toBeGreaterThanOrEqual(30_000);
    expect(CLOUD_COUNT).toBeLessThanOrEqual(40_000);
    expect(cloud.count).toBe(CLOUD_COUNT);
    for (const [name, layer] of Object.entries(CLOUD_LAYER))
      expect(indicesOf(layer)).toHaveLength(
        CLOUD_BUDGET[name as keyof typeof CLOUD_BUDGET],
      );
    let bad = 0;
    for (let i = 0; i < cloud.count; i++) {
      const p = pointOf(i),
        n = Math.hypot(
          cloud.normals[i * 3]!,
          cloud.normals[i * 3 + 1]!,
          cloud.normals[i * 3 + 2]!,
        ),
        r = cloud.cloud[i * 4 + 3]!;
      if (
        !Number.isFinite(p.x + p.y + p.z) ||
        Math.abs(n - 1) > 1e-3 ||
        !(r >= 0 && r < 1)
      )
        bad++;
    }
    expect(bad).toBe(0);
  });

  it('lies on the actual skin and inside the real disc thickness', () => {
    let worst = 0;
    for (const [layer, dorsal, inset] of [
      [CLOUD_LAYER.dorsal, true, 0.0061],
      [CLOUD_LAYER.ventral, false, 0.0051],
      [CLOUD_LAYER.rays, true, 0.0041],
    ] as const)
      for (const i of indicesOf(layer).slice(0, 600)) {
        const sigma = cloud.cloud[i * 4 + 1]!,
          xi = cloud.cloud[i * 4 + 2]!,
          q = discPoint(sigma, thetaOf(xi, dorsal), shape);
        worst = Math.max(worst, pointOf(i).distanceTo(q) - inset);
      }
    expect(worst).toBeLessThan(1e-4);
    // Volume points sit between ventral and dorsal at the very same (x, z),
    // so the height-field wing wave moves them rigidly with that skin.
    for (const i of indicesOf(CLOUD_LAYER.volume).slice(0, 800)) {
      const sigma = cloud.cloud[i * 4 + 1]!,
        xi = cloud.cloud[i * 4 + 2]!,
        top = discPoint(sigma, thetaOf(xi, true), shape),
        bottom = discPoint(sigma, thetaOf(xi, false), shape),
        p = pointOf(i);
      expect(p.x).toBeCloseTo(top.x, 5);
      expect(p.z).toBeCloseTo(top.z, 5);
      expect(p.y).toBeGreaterThan(bottom.y);
      expect(p.y).toBeLessThan(top.y);
    }
    // The volume follows the tissue: it is densest where the body is thick.
    const thick = indicesOf(CLOUD_LAYER.volume).filter(
      (i) =>
        discThickness(cloud.cloud[i * 4 + 1]!, cloud.cloud[i * 4 + 2]!, shape) >
        0.15,
    ).length;
    expect(thick / CLOUD_BUDGET.volume).toBeGreaterThan(0.4);
  });

  it('keeps the head, eyes and tail points on their own anatomy', () => {
    for (const i of indicesOf(CLOUD_LAYER.tail)) {
      const w = cloud.cloud[i * 4 + 1]!,
        c = tailCenter(w, shape);
      expect(pointOf(i).distanceTo(c)).toBeLessThanOrEqual(
        tailRadius(w) + 1e-5,
      );
    }
    for (const i of indicesOf(CLOUD_LAYER.eyes)) {
      const side = cloud.cloud[i * 4 + 1]!,
        c = eyeCenter(side, shape),
        p = pointOf(i);
      const e = Math.hypot(
        (p.x - c.x) / EYE_RADII.x,
        (p.y - c.y) / EYE_RADII.y,
        (p.z - c.z) / EYE_RADII.z,
      );
      expect(e).toBeCloseTo(1.04, 4);
    }
    const lobes = indicesOf(CLOUD_LAYER.lobes).map(pointOf);
    expect(lobes.filter((p) => p.x < 0)).toHaveLength(lobes.length / 2);
    expect(Math.max(...lobes.map((p) => p.z))).toBeGreaterThan(1.3);
    // The whole cloud stays inside the model's rest envelope.
    for (let i = 0; i < cloud.count; i++) {
      const p = pointOf(i);
      expect(Math.abs(p.x)).toBeLessThan(2.8);
      expect(p.z).toBeLessThan(1.5);
      expect(p.z).toBeGreaterThan(-3.5);
      expect(Math.abs(p.y)).toBeLessThan(0.5);
    }
  });

  it('concentrates light on the rounded outline for a readable silhouette', () => {
    const disc = [
      CLOUD_LAYER.dorsal,
      CLOUD_LAYER.ventral,
      CLOUD_LAYER.margin,
    ].flatMap(indicesOf);
    const edge = disc.filter((i) => {
      const xi = cloud.cloud[i * 4 + 2]!;
      return xi < 0.04 || xi > 0.96;
    }).length;
    // Edges are ~8% of the chord but carry far more of the skin light.
    expect(edge / disc.length).toBeGreaterThan(0.2);
  });

  it('is deterministic per seed and individual between seeds', () => {
    const again = buildSpectralCloud(31.4, shape),
      other = buildSpectralCloud(8.2, shape);
    expect(Array.from(again.positions)).toEqual(Array.from(cloud.positions));
    expect(Array.from(again.cloud)).toEqual(Array.from(cloud.cloud));
    expect(Array.from(other.positions.slice(0, 300))).not.toEqual(
      Array.from(cloud.positions.slice(0, 300)),
    );
  });
});

describe('manta spectral deformation contract', () => {
  it('moves cloud and skin with the very same deformation chunks', () => {
    for (const shader of [skinVertex, cloudVertex]) {
      expect(shader).toContain(WAVE_CHUNK);
      expect(shader).toContain('wingWave(position.xz)');
    }
    for (const shader of [tailVertex, cloudVertex]) {
      expect(shader).toContain(TAIL_CHUNK);
      expect(shader).toContain('tailOffset(along)');
    }
  });

  it('gives a skin point and every cloud point above it the same lift', () => {
    // The wave is a height field of rest (x, z): a volume point and its
    // dorsal/ventral pair share (x, z), so they rise together exactly.
    const i = indicesOf(CLOUD_LAYER.volume)[17]!,
      sigma = cloud.cloud[i * 4 + 1]!,
      xi = cloud.cloud[i * 4 + 2]!,
      p = pointOf(i),
      top = discPoint(sigma, thetaOf(xi, true), shape);
    for (const t of [0, 1.3, 4.7]) {
      const a = wingWave(p.x, p.z, t, 100).h,
        b = wingWave(top.x, top.z, t, 100).h;
      expect(Math.abs(a - b)).toBeLessThan(1e-5);
    }
  });
});

describe('MantaRay spectral composition', () => {
  it('draws tissue then one additive cloud within the combined budget', () => {
    const owned = uniforms(),
      manta = new MantaRay(owned, seededRandom(3));
    let draws = 0,
      vertices = 0;
    manta.root.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        draws++;
        vertices += o.geometry.getAttribute('position').count;
        const material = o.material as THREE.ShaderMaterial;
        expect(material.transparent).toBe(true);
        expect(material.depthWrite).toBe(false);
        expect(material.premultipliedAlpha).toBe(true);
        if (o instanceof THREE.Mesh) {
          expect(material.blending).toBe(THREE.NormalBlending);
          expect(o.renderOrder).toBe(MANTA_RENDER_ORDER.skin);
        }
      }
    });
    expect(draws).toBeLessThanOrEqual(6);
    expect(vertices).toBeLessThan(100_000);
    const points = cloudOf(manta),
      material = points.material as THREE.ShaderMaterial;
    expect(material.blending).toBe(THREE.AdditiveBlending);
    expect(points.renderOrder).toBe(MANTA_RENDER_ORDER.cloud);
    expect(points.geometry.getAttribute('position').count).toBe(CLOUD_COUNT);
    // World-sized splats read the owner's viewport and pixel ratio objects.
    expect(material.uniforms.uViewportHeight).toBe(owned.uViewportHeight);
    expect(material.uniforms.uPixelRatio).toBe(owned.uPixelRatio);
    expect(material.uniforms.uPulseAge).toBe(owned.uPulseAge);
    expect(material.uniforms.uGlow).toBe(owned.uGlow);
    expect(material.uniforms.uTint).toBe(owned.uTint);
  });

  it('draws a fixed number of caller values however large the cloud is', () => {
    let calls = 0;
    const random = seededRandom(11);
    new MantaRay(uniforms(), () => {
      calls++;
      return random();
    });
    expect(calls).toBe(MANTA_RANDOM_DRAWS);
  });

  it('keeps cloud buffers stable while articulating', () => {
    const manta = new MantaRay(uniforms(), seededRandom(5)),
      points = cloudOf(manta),
      arrays = Object.values(points.geometry.attributes).map((a) => a.array),
      snapshot = Array.from(points.geometry.getAttribute('position').array);
    for (let i = 0; i < 300; i++) manta.update(i / 30);
    expect(
      Object.values(points.geometry.attributes).map((a) => a.array),
    ).toEqual(arrays);
    expect(Array.from(points.geometry.getAttribute('position').array)).toEqual(
      snapshot,
    );
    expect(points.geometry.boundingSphere!.radius).toBeGreaterThan(3);
  });
});

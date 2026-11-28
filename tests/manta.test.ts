import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { seededRandom } from '../src/simulation/math';
import {
  MANTA,
  MANTA_PART,
  MANTA_RESOLUTION,
  REFERENCE_SHAPE,
  WING_WAVE,
  buildDetail,
  buildDisc,
  buildTail,
  discAt,
  discPoint,
  pulseEnvelope,
  wingWave,
  type MeshData,
} from '../src/render/manta-geometry';
import {
  skinFragment,
  skinVertex,
  tailVertex,
} from '../src/render/manta-shaders';
import {
  cloudFragment,
  cloudVertex,
} from '../src/render/manta-spectral-shaders';
import { MantaRay } from '../src/render/manta';

const uniforms = () => ({
  uTime: { value: 3 },
  uGlow: { value: 1 },
  uPulseAge: { value: 100 },
  uTint: { value: new THREE.Color(0.12, 0.72, 0.94) },
  uPixelRatio: { value: 1 },
  uViewportHeight: { value: 900 },
});
const drawables = (manta: MantaRay) => {
  const found: (THREE.Mesh | THREE.Points)[] = [];
  manta.root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points) found.push(o);
  });
  return found;
};
const bounds = (positions: ArrayLike<number>) => {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    const a = i % 3;
    min[a] = Math.min(min[a]!, positions[i]!);
    max[a] = Math.max(max[a]!, positions[i]!);
  }
  return { min, max };
};
const disc = buildDisc();
const detail = buildDetail();
const tail = buildTail();

/** Fraction of non-degenerate triangles whose winding agrees with normals. */
function windingAgreement(mesh: MeshData): number {
  const p = mesh.positions,
    n = mesh.normals,
    ix = mesh.indices;
  let agree = 0,
    total = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = [ix[t]!, ix[t + 1]!, ix[t + 2]!];
    const e1 = [0, 1, 2].map((k) => p[b * 3 + k]! - p[a * 3 + k]!),
      e2 = [0, 1, 2].map((k) => p[c * 3 + k]! - p[a * 3 + k]!);
    const f = [
      e1[1]! * e2[2]! - e1[2]! * e2[1]!,
      e1[2]! * e2[0]! - e1[0]! * e2[2]!,
      e1[0]! * e2[1]! - e1[1]! * e2[0]!,
    ];
    if (Math.hypot(f[0]!, f[1]!, f[2]!) < 1e-10) continue;
    total++;
    let dot = 0;
    for (const v of [a, b, c])
      dot += f[0]! * n[v * 3]! + f[1]! * n[v * 3 + 1]! + f[2]! * n[v * 3 + 2]!;
    if (dot > 0) agree++;
  }
  return agree / total;
}

describe('manta geometry', () => {
  it('has a recognizable manta planform and landmarks', () => {
    const d = bounds(disc.positions),
      h = bounds(detail.positions),
      t = bounds(tail.positions);
    const span = d.max[0]! - d.min[0]!;
    expect(span).toBeGreaterThan(5.0);
    expect(span).toBeLessThan(5.6);
    // Cephalic lobes reach the nose; the disc ends at the tail root.
    expect(h.max[2]!).toBeCloseTo(MANTA.lobeZ, 1);
    expect(d.max[2]!).toBeLessThan(h.max[2]!);
    expect(d.min[2]!).toBeCloseTo(MANTA.bodyRearZ, 1);
    expect(t.min[2]!).toBeCloseTo(MANTA.tailZ, 1);
    // Wingtips sweep back behind the head and the body is the thickest part.
    const tip = discPoint(1, 0),
      head = discPoint(0, 0);
    expect(tip.z).toBeLessThan(head.z - 1.5);
    const centre = discAt(0, 0.2, true).y - discAt(0, 0.2, false).y,
      wing = discAt(1.6, -0.1, true).y - discAt(1.6, -0.1, false).y;
    expect(centre).toBeGreaterThan(0.25);
    expect(wing).toBeGreaterThan(0.01);
    expect(wing).toBeLessThan(centre / 3);
  });

  it('closes the disc and mirrors its wings exactly', () => {
    const { span, loop } = MANTA_RESOLUTION,
      cols = loop + 1,
      p = disc.positions,
      n = disc.normals;
    let mirror = 0;
    for (let i = 0; i < span; i++)
      for (let k = 0; k < cols; k++) {
        const a = (i * cols + k) * 3,
          b = ((span - 1 - i) * cols + k) * 3;
        mirror = Math.max(
          mirror,
          Math.abs(p[a]! + p[b]!),
          Math.abs(p[a + 1]! - p[b + 1]!),
          Math.abs(p[a + 2]! - p[b + 2]!),
          Math.abs(n[a]! + n[b]!),
          Math.abs(n[a + 1]! - n[b + 1]!),
        );
        // Leading-edge seam: first and last loop samples coincide.
        if (k === 0) {
          const s = (i * cols + loop) * 3;
          for (let c = 0; c < 3; c++) expect(p[a + c]).toBe(p[s + c]);
        }
      }
    expect(mirror).toBeLessThan(1e-6);
    // Dorsal lies above ventral everywhere inside the outline.
    for (const sigma of [-0.9, -0.5, 0, 0.3, 0.8])
      for (const theta of [0.4, 1.2, 2.0, 2.8]) {
        const top = discPoint(sigma, theta),
          bottom = discPoint(sigma, Math.PI * 2 - theta);
        expect(top.y).toBeGreaterThan(bottom.y);
        expect(top.z).toBeCloseTo(bottom.z, 10);
      }
  });

  it('is a smooth skin: continuous normals and consistent outward winding', () => {
    const { span, loop } = MANTA_RESOLUTION,
      cols = loop + 1,
      n = disc.normals;
    let worst = 1;
    for (let i = 0; i < span - 1; i++) {
      if (Math.abs((2 * i) / (span - 1) - 1) > 0.95) continue;
      for (let k = 0; k < loop; k++) {
        const a = (i * cols + k) * 3,
          b = ((i + 1) * cols + k) * 3,
          c = (i * cols + k + 1) * 3;
        for (const o of [b, c])
          worst = Math.min(
            worst,
            n[a]! * n[o]! + n[a + 1]! * n[o + 1]! + n[a + 2]! * n[o + 2]!,
          );
      }
    }
    // No hinge or crease anywhere on the wing: neighbouring normals agree.
    expect(worst).toBeGreaterThan(0.8);
    for (const mesh of [disc, detail, tail])
      expect(windingAgreement(mesh)).toBeGreaterThan(0.99);
  });

  it('keeps every buffer finite with unit normals and valid indices', () => {
    for (const mesh of [disc, detail, tail]) {
      const count = mesh.positions.length / 3;
      expect(mesh.normals.length).toBe(mesh.positions.length);
      expect(mesh.surface.length).toBe(mesh.positions.length);
      for (const v of mesh.positions) expect(Number.isFinite(v)).toBe(true);
      for (let i = 0; i < count; i++) {
        const l = Math.hypot(
          mesh.normals[i * 3]!,
          mesh.normals[i * 3 + 1]!,
          mesh.normals[i * 3 + 2]!,
        );
        expect(Math.abs(l - 1)).toBeLessThan(1e-3);
      }
      for (const index of mesh.indices) expect(index).toBeLessThan(count);
    }
    // Paired cephalic lobes and eyes, mirrored about the midline.
    for (const part of [MANTA_PART.lobe, MANTA_PART.eye]) {
      let left = 0,
        right = 0;
      for (let i = 0; i < detail.surface.length / 3; i++)
        if (detail.surface[i * 3] === part) {
          if (detail.positions[i * 3]! < 0) left++;
          else right++;
        }
      expect(left).toBeGreaterThan(0);
      expect(left).toBe(right);
    }
  }, 20000);
});

describe('manta wing wave', () => {
  it('is zero on the body, bounded, and grows toward the tips', () => {
    let peak = 0;
    for (let t = 0; t < 8; t += 0.05) {
      expect(Math.abs(wingWave(0, 0.3, t, 100).h)).toBe(0);
      const tip = wingWave(MANTA.halfSpan, -0.9, t, 0.9);
      peak = Math.max(peak, Math.abs(tip.h));
      expect(Math.abs(wingWave(0.3, 0.8, t, 0.9).h)).toBeLessThan(0.02);
    }
    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThanOrEqual(
      WING_WAVE.amplitude * (1 + WING_WAVE.pulseBoost) + 1e-9,
    );
    expect(pulseEnvelope(0)).toBe(0);
    expect(pulseEnvelope(100)).toBe(0);
  });

  it('supplies the gradient used to bend the shading normals', () => {
    const e = 1e-5;
    for (const [x, z, t] of [
      [1.2, 0.1, 0.3],
      [-2.1, -0.5, 2.2],
      [0.5, 0.6, 5.1],
    ] as const) {
      const w = wingWave(x, z, t, 0.7),
        fx =
          (wingWave(x + e, z, t, 0.7).h - wingWave(x - e, z, t, 0.7).h) /
          (2 * e),
        fz =
          (wingWave(x, z + e, t, 0.7).h - wingWave(x, z - e, t, 0.7).h) /
          (2 * e);
      expect(w.dx).toBeCloseTo(fx, 5);
      expect(w.dz).toBeCloseTo(fz, 5);
    }
  });

  it('travels outward along the span', () => {
    // A crest at s=0.5 reaches s=0.9 later.
    const crestTime = (x: number) => {
      let best = 0,
        bestH = -Infinity;
      for (let t = 0; t < (2 * Math.PI) / WING_WAVE.omega; t += 0.002) {
        const h = wingWave(x, 0, t, 100).h;
        if (h > bestH) {
          bestH = h;
          best = t;
        }
      }
      return best;
    };
    const inner = crestTime(0.5 * MANTA.halfSpan),
      outer = crestTime(0.9 * MANTA.halfSpan);
    const period = (2 * Math.PI) / WING_WAVE.omega;
    expect((((outer - inner) % period) + period) % period).toBeLessThan(
      period / 2,
    );
  });
});

describe('MantaRay', () => {
  it('is visible on construction within a bounded draw and vertex budget', () => {
    const manta = new MantaRay(uniforms(), seededRandom(4));
    const parts = drawables(manta);
    expect(parts.length).toBeLessThanOrEqual(12);
    let vertices = 0;
    for (const part of parts) {
      expect(part.visible).toBe(true);
      vertices += part.geometry.getAttribute('position').count;
      expect(part.geometry.boundingSphere!.radius).toBeGreaterThan(0.5);
    }
    // Tissue meshes plus the spectral cloud stay within the combined budget.
    expect(vertices).toBeLessThan(100_000);
    expect(manta.root.position.toArray()).toEqual([0, 0, 0]);
    expect(manta.root.scale.toArray()).toEqual([1, 1, 1]);
    expect(manta.root.quaternion.toArray()).toEqual([0, 0, 0, 1]);
  });

  it('shares the owner uniform objects and uses randomness only when built', () => {
    const owned = uniforms();
    let calls = 0;
    const random = seededRandom(9),
      counted = () => {
        calls++;
        return random();
      };
    const manta = new MantaRay(owned, counted);
    const built = calls;
    for (const part of drawables(manta)) {
      const material = part.material as THREE.ShaderMaterial;
      for (const key of Object.keys(owned) as (keyof typeof owned)[])
        expect(material.uniforms[key]).toBe(owned[key]);
    }
    for (let i = 0; i < 50; i++) manta.update(i * 0.37);
    expect(calls).toBe(built);
  });

  it('articulates through a uniform without moving the root or growing buffers', () => {
    const manta = new MantaRay(uniforms(), seededRandom(2));
    const parts = drawables(manta);
    const before = parts.map((p) => ({
      geometry: p.geometry,
      material: p.material,
      arrays: Object.values(p.geometry.attributes).map((a) => a.array),
      count: p.geometry.getAttribute('position').count,
    }));
    const swim = (parts[0]!.material as THREE.ShaderMaterial).uniforms.uSwim!;
    manta.update(10);
    const at10 = swim.value as number;
    manta.update(11.5);
    expect((swim.value as number) - at10).toBeCloseTo(1.5, 10);
    manta.update(Number.NaN);
    manta.update(Infinity);
    expect(Number.isFinite(swim.value)).toBe(true);
    for (let i = 0; i < 500; i++) manta.update(i / 60);
    expect(drawables(manta)).toHaveLength(parts.length);
    parts.forEach((p, i) => {
      expect(p.geometry).toBe(before[i]!.geometry);
      expect(p.material).toBe(before[i]!.material);
      expect(Object.values(p.geometry.attributes).map((a) => a.array)).toEqual(
        before[i]!.arrays,
      );
      expect(p.geometry.getAttribute('position').count).toBe(before[i]!.count);
    });
    expect(manta.root.matrix.equals(new THREE.Matrix4())).toBe(true);
  });

  it('is deterministic for a seed and individual between seeds', () => {
    const arrays = (seed: number) =>
      drawables(new MantaRay(uniforms(), seededRandom(seed))).map((p) =>
        Array.from(p.geometry.getAttribute('position').array),
      );
    const a = arrays(21),
      b = arrays(21),
      c = arrays(22);
    expect(a).toEqual(b);
    expect(a[0]).not.toEqual(c[0]);
    // The reference shape stays within the documented dimensions.
    expect(REFERENCE_SHAPE.span).toBe(1);
  });

  it('uses portable shader source without textures or shadowed builtins', () => {
    const all = [
      skinVertex,
      tailVertex,
      skinFragment,
      cloudVertex,
      cloudFragment,
    ].join('\n');
    expect(all).not.toMatch(/sampler|texture/);
    expect(all).not.toMatch(
      /\b(float|vec[234])\s+(distance|length|step|smoothstep|mix|clamp|dot|normalize|sample|patch)\b/,
    );
    // Fractional powers only take clamped or non-negative bases.
    expect(all).not.toMatch(/pow\(\s*\(/);
    for (const shader of [skinVertex, tailVertex, cloudVertex])
      expect(shader).toContain('uSwim');
  });
});

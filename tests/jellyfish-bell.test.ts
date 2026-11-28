import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bellPoint, seededRandom } from '../src/simulation/math';
import { Creature } from '../src/simulation/creature';
import {
  ORAL_T,
  ORAL_Y,
  RIM_T,
  exumbrella,
  manubriumPoint,
  mesoglea,
  subumbrella,
} from '../src/render/jellyfish-bell-geometry';
import { JellyfishBell } from '../src/render/jellyfish-bell';

const uniforms = () => ({
  uTime: { value: 0 },
  uGlow: { value: 1 },
  uPulseAge: { value: 100 },
  uTint: { value: new THREE.Color(0.12, 0.72, 1) },
  uPixelRatio: { value: 1 },
});
const meshes = (bell: JellyfishBell): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  bell.root.traverse((o) => {
    if (o instanceof THREE.Mesh) found.push(o);
  });
  return found;
};

describe('hero jellyfish bell', () => {
  it('passes exactly through every marginal tentacle anchor', () => {
    for (const lobePhase of [0, 0.27, -0.3])
      for (let i = 0; i < 64; i++) {
        const angle = (i / 64) * Math.PI * 2,
          p = exumbrella(angle, RIM_T, { lobePhase }),
          q = bellPoint(angle, RIM_T);
        expect(p.x).toBeCloseTo(q.x, 12);
        expect(p.y).toBeCloseTo(q.y, 12);
        expect(p.z).toBeCloseTo(q.z, 12);
      }
  });

  it('meets the simulated creature anchors at rest scale', () => {
    const creature = new Creature(seededRandom(3), 64);
    for (const f of creature.filaments) {
      const anchor = creature.anchor(f.angle, f.oral),
        s = creature.scale,
        local = f.oral
          ? manubriumPoint(f.angle, 1)
          : exumbrella(f.angle, RIM_T, { lobePhase: 0.2 });
      expect(creature.position.x + local.x * s.x).toBeCloseTo(anchor.x, 6);
      expect(creature.position.y + local.y * s.y).toBeCloseTo(anchor.y, 6);
      expect(creature.position.z + local.z * s.z).toBeCloseTo(anchor.z, 6);
    }
  });

  it('ends the four manubrium corners on the oral arm roots', () => {
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2,
        p = manubriumPoint(angle, 1),
        oral = bellPoint(angle, ORAL_T);
      expect(p.x).toBeCloseTo(oral.x, 6);
      expect(p.y).toBeCloseTo(ORAL_Y, 12);
      expect(p.z).toBeCloseTo(oral.z, 6);
    }
  });

  it('keeps the lining inside the lens with a thinning mesoglea', () => {
    expect(mesoglea(0)).toBeGreaterThan(mesoglea(0.9));
    for (const t of [0, 0.3, 0.6, 0.9]) {
      const outer = exumbrella(0.4, t),
        inner = subumbrella(0.4, t);
      expect(Math.hypot(inner.x, inner.y - 0.1, inner.z)).toBeLessThan(
        Math.hypot(outer.x, outer.y - 0.1, outer.z),
      );
    }
  });

  it('stays inside a fixed geometry and draw budget with finite data', () => {
    const bell = new JellyfishBell(uniforms(), seededRandom(9));
    const parts = meshes(bell);
    expect(parts.length).toBeLessThanOrEqual(15);
    let vertices = 0,
      triangles = 0,
      nonFinite = 0,
      badNormals = 0,
      badIndices = 0;
    for (const mesh of parts) {
      const position = mesh.geometry.getAttribute('position'),
        normal = mesh.geometry.getAttribute('normal'),
        index = mesh.geometry.getIndex()!;
      vertices += position.count;
      triangles += index.count / 3;
      for (let i = 0; i < position.count; i++) {
        if (
          !Number.isFinite(
            position.getX(i) + position.getY(i) + position.getZ(i),
          )
        )
          nonFinite++;
        const length = Math.hypot(
          normal.getX(i),
          normal.getY(i),
          normal.getZ(i),
        );
        if (Math.abs(length - 1) > 1e-3) badNormals++;
      }
      for (let i = 0; i < index.count; i++)
        if (index.getX(i) >= position.count) badIndices++;
    }
    expect({ nonFinite, badNormals, badIndices }).toEqual({
      nonFinite: 0,
      badNormals: 0,
      badIndices: 0,
    });
    expect(vertices).toBeLessThan(100_000);
    expect(triangles).toBeLessThan(150_000);
  });

  it('shares the owner uniforms and consumes randomness only when built', () => {
    const owned = uniforms();
    let calls = 0;
    const random = seededRandom(5),
      counted = () => {
        calls++;
        return random();
      };
    const bell = new JellyfishBell(owned, counted);
    const built = calls;
    for (const mesh of meshes(bell)) {
      const material = mesh.material as THREE.ShaderMaterial;
      expect(material.uniforms.uTime).toBe(owned.uTime);
      expect(material.uniforms.uTint).toBe(owned.uTint);
      expect(material.uniforms.uPulseAge).toBe(owned.uPulseAge);
      expect(material.uniforms.uGlow).toBe(owned.uGlow);
    }
    bell.root.updateMatrixWorld(true);
    expect(calls).toBe(built);
  });

  it('is deterministic for a seed', () => {
    const a = meshes(new JellyfishBell(uniforms(), seededRandom(12))),
      b = meshes(new JellyfishBell(uniforms(), seededRandom(12)));
    a.forEach((mesh, i) =>
      expect(
        Array.from(mesh.geometry.getAttribute('position').array.slice(0, 600)),
      ).toEqual(
        Array.from(b[i]!.geometry.getAttribute('position').array.slice(0, 600)),
      ),
    );
  });
});

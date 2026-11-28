import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { seededRandom } from '../src/simulation/math';
import { Hammerhead, type HammerheadUniforms } from '../src/render/hammerhead';

const uniforms = (): HammerheadUniforms => ({
  uTime: { value: 0 },
  uPulseAge: { value: 0.4 },
  uGlow: { value: 1 },
  uTint: { value: new THREE.Color(0.12, 0.72, 0.94) },
  uPixelRatio: { value: 1 },
  uViewportHeight: { value: 900 },
});

function bodyOf(shark: Hammerhead): THREE.Mesh {
  return shark.root.children[0] as THREE.Mesh;
}

function positions(shark: Hammerhead): Float32Array {
  return bodyOf(shark).geometry.getAttribute('position').array as Float32Array;
}

function extent(
  values: Float32Array,
  axis: number,
): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = axis; i < values.length; i += 3) {
    const value = values[i]!;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { min, max };
}

describe('hammerhead', () => {
  it('builds a bounded local shark with the hammer, trunk, fin and tail landmarks', () => {
    const shared = uniforms();
    const shark = new Hammerhead(shared, seededRandom(7));
    expect(shark.root.position.lengthSq()).toBe(0);
    expect(shark.root.scale.x).toBe(1);
    expect(shark.root.quaternion.x).toBe(0);
    expect(shark.root.children.length).toBeGreaterThan(0);
    expect(shark.root.children.length).toBeLessThan(16);
    const mesh = bodyOf(shark);
    const geometry = mesh.geometry;
    const count = geometry.getAttribute('position').count;
    expect(count).toBeGreaterThan(800);
    expect(count).toBeLessThan(60_000);
    const index = geometry.getIndex()!;
    expect(index.count).toBeGreaterThan(count);
    for (let i = 0; i < index.count; i++)
      expect(index.getX(i)).toBeLessThan(count);
    const place = positions(shark);
    for (let i = 0; i < place.length; i++)
      expect(Number.isFinite(place[i])).toBe(true);
    const normals = geometry.getAttribute('normal').array as Float32Array;
    for (let i = 0; i < normals.length; i += 3) {
      const length = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!);
      expect(length).toBeGreaterThan(0.9);
      expect(length).toBeLessThan(1.1);
    }
    const x = extent(place, 0);
    const y = extent(place, 1);
    const z = extent(place, 2);
    expect(x.max - x.min).toBeGreaterThan(1.6);
    expect(x.max - x.min).toBeLessThan(2);
    expect(z.max).toBeGreaterThan(1.3);
    expect(z.max).toBeLessThan(1.55);
    expect(z.min).toBeGreaterThan(-2.65);
    expect(z.min).toBeLessThan(-2.35);
    let noseX = 0;
    let widestZ = 0;
    for (let i = 0; i < place.length; i += 3) {
      if (place[i + 2]! > z.max - 0.02)
        noseX = Math.max(noseX, Math.abs(place[i]!));
      if (Math.abs(place[i]!) > 0.75)
        widestZ = Math.max(widestZ, place[i + 2]!);
    }
    expect(noseX).toBeLessThan(0.25);
    expect(widestZ).toBeGreaterThan(0.55);
    const part = geometry.getAttribute('aPart').array as Float32Array;
    let midRadius = 0;
    let eyes = 0;
    let eyeSpan = 0;
    let dorsalZ = 0;
    for (let i = 0; i < count; i++) {
      if (part[i]! < 0.5 && Math.abs(place[i * 3 + 2]!) < 0.12) {
        midRadius = Math.max(
          midRadius,
          Math.hypot(place[i * 3]!, place[i * 3 + 1]!),
        );
      }
      if (part[i]! > 0.5 && part[i]! < 1.5) {
        eyes += 1;
        eyeSpan = Math.max(eyeSpan, Math.abs(place[i * 3]!));
      }
      if (place[i * 3 + 1] === y.max) dorsalZ = place[i * 3 + 2]!;
    }
    expect(midRadius).toBeGreaterThan(0.3);
    expect(midRadius).toBeLessThan(0.45);
    expect(eyes).toBeGreaterThanOrEqual(8);
    expect(eyeSpan).toBeGreaterThan(0.7);
    expect(y.max).toBeGreaterThan(0.7);
    expect(dorsalZ).toBeLessThan(0.2);
    expect(dorsalZ).toBeGreaterThan(-0.7);
    let secondDorsal = -Infinity;
    let lowerLobe = Infinity;
    let rearY = 0;
    for (let i = 0; i < place.length; i += 3) {
      const py = place[i + 1]!;
      const pz = place[i + 2]!;
      if (pz < -0.95 && pz > -1.4) secondDorsal = Math.max(secondDorsal, py);
      if (pz < -1.75 && py < lowerLobe) lowerLobe = py;
      if (pz < z.min + 0.04) rearY = py;
    }
    expect(secondDorsal).toBeGreaterThan(0.28);
    expect(secondDorsal).toBeLessThan(0.55);
    expect(lowerLobe).toBeLessThan(-0.25);
    expect(rearY).toBeGreaterThan(0.12);
    const material = mesh.material as THREE.ShaderMaterial;
    expect(material.uniforms.uTime).toBe(shared.uTime);
    expect(material.uniforms.uPulseAge).toBe(shared.uPulseAge);
    expect(material.uniforms.uGlow).toBe(shared.uGlow);
    expect(material.uniforms.uTint).toBe(shared.uTint);
    expect(material.uniforms.uPixelRatio).toBe(shared.uPixelRatio);
    expect(material.uniforms.uViewportHeight).toBe(shared.uViewportHeight);
    expect(material.forceSinglePass).toBe(true);
  });

  it('keeps the head steady, sweeps the tail, and reuses its buffers', () => {
    const shark = new Hammerhead(uniforms(), seededRandom(3));
    const held = positions(shark);
    const rest = held.slice();
    const count = held.length / 3;
    let nose = 0;
    let tail = 0;
    let noseZ = -Infinity;
    let tailZ = Infinity;
    for (let i = 0; i < count; i++) {
      const z = rest[i * 3 + 2]!;
      if (z > noseZ) {
        noseZ = z;
        nose = i;
      }
      if (z < tailZ) {
        tailZ = z;
        tail = i;
      }
    }
    let headTravel = 0;
    let tailTravel = 0;
    for (let step = 1; step <= 8; step++) {
      shark.update(step * 0.35);
      expect(positions(shark)).toBe(held);
      expect(shark.root.position.lengthSq()).toBe(0);
      expect(shark.root.scale.x).toBe(1);
      headTravel = Math.max(
        headTravel,
        Math.abs(held[nose * 3]! - rest[nose * 3]!),
      );
      tailTravel = Math.max(
        tailTravel,
        Math.abs(held[tail * 3]! - rest[tail * 3]!),
      );
      for (let i = 0; i < held.length; i++) {
        expect(Number.isFinite(held[i])).toBe(true);
        expect(Math.abs(held[i]!)).toBeLessThan(3);
      }
    }
    expect(headTravel).toBeLessThan(0.02);
    expect(tailTravel).toBeGreaterThan(0.05);
    expect(bodyOf(shark).geometry.getAttribute('position').count).toBe(count);
  });

  it('repeats the same seed exactly', () => {
    const first = new Hammerhead(uniforms(), seededRandom(11));
    const second = new Hammerhead(uniforms(), seededRandom(11));
    first.update(0.8);
    second.update(0.8);
    expect(Array.from(positions(first))).toEqual(Array.from(positions(second)));
  });
});

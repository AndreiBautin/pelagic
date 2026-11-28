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
    const fins = finPoints(place, part);
    const pectoral = fins.filter(
      (point) => point[0] > 0.2 && point[1] < 0.05 && point[2] > -0.45,
    );
    expect(pectoral.length).toBeGreaterThan(40);
    expect(offPlane(pectoral)).toBeGreaterThan(0.008);
    expect(tipRadius(pectoral)).toBeLessThan(0.06);
    const pectoralRoot = pectoral.filter((point) => point[0] < 0.38);
    expect(spread(pectoralRoot, 2)).toBeGreaterThan(0.22);
    const dorsal = fins.filter(
      (point) => Math.abs(point[0]) < 0.15 && point[1] > 0.4 && point[2] > -0.7,
    );
    expect(dorsal.length).toBeGreaterThan(40);
    expect(offPlane(dorsal)).toBeGreaterThan(0.006);
    expect(tipRadius(dorsal)).toBeLessThan(0.06);
    const caudal = fins.filter((point) => point[2] < -1.5);
    let upperRear = Infinity;
    let notchRear = Infinity;
    for (const point of caudal) {
      if (point[1] > 0.2) upperRear = Math.min(upperRear, point[2]);
      if (Math.abs(point[1]) < 0.08) notchRear = Math.min(notchRear, point[2]);
    }
    expect(upperRear).toBeLessThan(-2.35);
    expect(notchRear).toBeLessThan(-1.5);
    expect(notchRear).toBeGreaterThan(upperRear + 0.3);
    expect(offPlane(caudal.filter((point) => point[1] > 0.15))).toBeGreaterThan(
      0.006,
    );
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

  it('keeps a bounded spectral cloud on the moving body', () => {
    const shared = uniforms();
    const shark = new Hammerhead(shared, seededRandom(5));
    const mesh = bodyOf(shark);
    const points = shark.root.children[1] as THREE.Points;
    expect(shark.root.children.length).toBeLessThan(8);
    const meshCount = mesh.geometry.getAttribute('position').count;
    const cloudAttr = points.geometry.getAttribute('position');
    expect(cloudAttr.count).toBeGreaterThanOrEqual(28_000);
    expect(cloudAttr.count).toBeLessThanOrEqual(38_000);
    expect(meshCount + cloudAttr.count).toBeLessThan(100_000);
    const material = points.material as THREE.ShaderMaterial;
    expect(material.uniforms.uTime).toBe(shared.uTime);
    expect(material.uniforms.uGlow).toBe(shared.uGlow);
    expect(material.uniforms.uPulseAge).toBe(shared.uPulseAge);
    expect(material.uniforms.uTint).toBe(shared.uTint);
    expect(material.uniforms.uPixelRatio).toBe(shared.uPixelRatio);
    expect(material.uniforms.uViewportHeight).toBe(shared.uViewportHeight);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    const held = cloudAttr.array as Float32Array;
    const rest = held.slice();
    const head: number[] = [];
    const tail: number[] = [];
    for (let i = 0; i < cloudAttr.count; i++) {
      const z = rest[i * 3 + 2]!;
      if (z > 1.2) head.push(i);
      if (z < -2.2) tail.push(i);
      expect(Number.isFinite(rest[i * 3]! + rest[i * 3 + 1]! + z)).toBe(true);
    }
    expect(head.length).toBeGreaterThan(30);
    expect(tail.length).toBeGreaterThan(30);
    shark.update(1.1);
    expect(cloudAttr.array).toBe(held);
    expect(cloudAttr.count).toBe(rest.length / 3);
    let headMove = 0;
    let tailMove = 0;
    for (const index of head) {
      headMove = Math.max(
        headMove,
        Math.abs(held[index * 3]! - rest[index * 3]!),
      );
    }
    for (const index of tail) {
      tailMove = Math.max(
        tailMove,
        Math.abs(held[index * 3]! - rest[index * 3]!),
      );
    }
    expect(headMove).toBeLessThan(0.02);
    expect(tailMove).toBeGreaterThan(0.04);
    const twin = new Hammerhead(uniforms(), seededRandom(5));
    twin.update(1.1);
    const other = (twin.root.children[1] as THREE.Points).geometry.getAttribute(
      'position',
    ).array as Float32Array;
    expect(Array.from(held)).toEqual(Array.from(other));
  });

  it('repeats the same seed exactly', () => {
    const first = new Hammerhead(uniforms(), seededRandom(11));
    const second = new Hammerhead(uniforms(), seededRandom(11));
    first.update(0.8);
    second.update(0.8);
    expect(Array.from(positions(first))).toEqual(Array.from(positions(second)));
  });
});

type Point = [number, number, number];

function finPoints(place: Float32Array, part: Float32Array): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < part.length; i++) {
    if (part[i]! < 2.5) continue;
    points.push([place[i * 3]!, place[i * 3 + 1]!, place[i * 3 + 2]!]);
  }
  return points;
}

function spread(points: Point[], axis: 0 | 1 | 2): number {
  let min = Infinity;
  let max = -Infinity;
  for (const point of points) {
    min = Math.min(min, point[axis]);
    max = Math.max(max, point[axis]);
  }
  return max - min;
}

/** Cross-section radius within 4.5 cm of the tip, measured across the span. */
function tipRadius(points: Point[]): number {
  let root = points[0]!;
  let tip = points[0]!;
  let rootDistance = Infinity;
  let tipDistance = -1;
  for (const point of points) {
    const distance = Math.hypot(point[0], point[1], point[2]);
    if (distance < rootDistance) {
      rootDistance = distance;
      root = point;
    }
    if (distance > tipDistance) {
      tipDistance = distance;
      tip = point;
    }
  }
  const sx = tip[0] - root[0];
  const sy = tip[1] - root[1];
  const sz = tip[2] - root[2];
  const spanLength = Math.hypot(sx, sy, sz) || 1;
  let radius = 0;
  for (const point of points) {
    const rx = point[0] - root[0];
    const ry = point[1] - root[1];
    const rz = point[2] - root[2];
    const along = (rx * sx + ry * sy + rz * sz) / spanLength;
    if (along < spanLength - 0.045) continue;
    const axial = along / spanLength;
    radius = Math.max(
      radius,
      Math.hypot(rx - sx * axial, ry - sy * axial, rz - sz * axial),
    );
  }
  return radius;
}

function offPlane(points: Point[]): number {
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const point of points) {
    cx += point[0];
    cy += point[1];
    cz += point[2];
  }
  const count = points.length || 1;
  cx /= count;
  cy /= count;
  cz /= count;
  const center: Point = [cx, cy, cz];
  let origin = points[0]!;
  let best = -1;
  for (const point of points) {
    const distance = Math.hypot(point[0] - cx, point[1] - cy, point[2] - cz);
    if (distance > best) {
      best = distance;
      origin = point;
    }
  }
  let far = points[0]!;
  best = -1;
  for (const point of points) {
    const distance = Math.hypot(
      point[0] - origin[0],
      point[1] - origin[1],
      point[2] - origin[2],
    );
    if (distance > best) {
      best = distance;
      far = point;
    }
  }
  const axis: Point = [
    far[0] - origin[0],
    far[1] - origin[1],
    far[2] - origin[2],
  ];
  let across = points[0]!;
  best = -1;
  for (const point of points) {
    const rx = point[0] - origin[0];
    const ry = point[1] - origin[1];
    const rz = point[2] - origin[2];
    const nx = axis[1] * rz - axis[2] * ry;
    const ny = axis[2] * rx - axis[0] * rz;
    const nz = axis[0] * ry - axis[1] * rx;
    const area = nx * nx + ny * ny + nz * nz;
    if (area > best) {
      best = area;
      across = point;
    }
  }
  let nx =
    axis[1] * (across[2] - origin[2]) - axis[2] * (across[1] - origin[1]);
  let ny =
    axis[2] * (across[0] - origin[0]) - axis[0] * (across[2] - origin[2]);
  let nz =
    axis[0] * (across[1] - origin[1]) - axis[1] * (across[0] - origin[0]);
  const length = Math.hypot(nx, ny, nz) || 1;
  nx /= length;
  ny /= length;
  nz /= length;
  let reach = 0;
  for (const point of points) {
    reach = Math.max(
      reach,
      Math.abs(
        (point[0] - center[0]) * nx +
          (point[1] - center[1]) * ny +
          (point[2] - center[2]) * nz,
      ),
    );
  }
  return reach;
}

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  OpenWaterView,
  openWaterFraming,
  type Swimmer,
} from '../src/render/open-water';
import { OpenWater } from '../src/simulation/open-water';
import { seededRandom, vec, bellPoint } from '../src/simulation/math';
import { MANTA } from '../src/render/manta-geometry';
import { buildHammerhead } from '../src/render/hammerhead-geometry';
import { Creature } from '../src/simulation/creature';

describe('open-water composition', () => {
  it('gives each companion a main dimension at least as large as the jellyfish', () => {
    const life = new OpenWater(seededRandom(47));
    const jelly = new Creature(seededRandom(70421), 64, 1.32);
    let bottom = Infinity;
    for (const filament of jelly.filaments)
      for (const point of filament.points) bottom = Math.min(bottom, point.y);
    const top = jelly.position.y + bellPoint(0, 0).y * jelly.scale.y;
    const height = top - bottom;
    expect(MANTA.halfSpan * 2 * 0.98 * life.manta.scale).toBeGreaterThanOrEqual(
      height,
    );
    const geometry = buildHammerhead(seededRandom(47));
    let nose = -Infinity;
    let tail = Infinity;
    for (let i = 2; i < geometry.positions.length; i += 3) {
      nose = Math.max(nose, geometry.positions[i]!);
      tail = Math.min(tail, geometry.positions[i]!);
    }
    expect((nose - tail) * life.hammerhead.scale).toBeGreaterThanOrEqual(
      height,
    );
  });
  it('keeps both animals upright and the full manta wing outside the luminous rim', () => {
    const manta: Swimmer = { root: new THREE.Group(), update: () => {} };
    const shark: Swimmer = { root: new THREE.Group(), update: () => {} };
    const view = new OpenWaterView(manta, shark, seededRandom(47));
    const center = vec(0.2, 0.55, -0.1);
    for (let i = 0; i <= 480; i++) {
      view.update(i / 4, center);
      for (const model of [manta, shark]) {
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
          model.root.quaternion,
        );
        expect(up.y).toBeGreaterThan(0.9);
      }
      const horizontal = Math.hypot(
        manta.root.position.x - center.x,
        manta.root.position.z - center.z,
      );
      const fullWing = MANTA.halfSpan * 1.02 * manta.root.scale.x;
      expect(horizontal - fullWing).toBeGreaterThan(1.32 + 0.6);
    }
  });
  it('applies one world scale and aligns local forward with the actual path', () => {
    const calls: number[] = [];
    const manta: Swimmer = {
      root: new THREE.Group(),
      update: (time) => calls.push(time),
    };
    const shark: Swimmer = {
      root: new THREE.Group(),
      update: (time) => calls.push(time),
    };
    const view = new OpenWaterView(manta, shark, seededRandom(47));
    const expected = new OpenWater(seededRandom(47));
    const center = vec(0.2, 0.6, -0.1);
    for (const time of [0, 12, 37, 65]) {
      view.update(time, center);
      expected.sample(time, center);
      for (const [model, pose] of [
        [manta, expected.manta],
        [shark, expected.hammerhead],
      ] as const) {
        expect(model.root.parent).toBe(view.root);
        expect(model.root.position.toArray()).toEqual([
          pose.position.x,
          pose.position.y,
          pose.position.z,
        ]);
        expect(model.root.scale.toArray()).toEqual([
          pose.scale,
          pose.scale,
          pose.scale,
        ]);
        const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(
          model.root.quaternion,
        );
        expect(
          forward.distanceTo(
            new THREE.Vector3(pose.heading.x, pose.heading.y, pose.heading.z),
          ),
        ).toBeLessThan(1e-10);
      }
    }
    expect(calls).toEqual([0, 0, 12, 12, 37, 37, 65, 65]);
    const before = manta.root.position.toArray();
    view.update(NaN, center);
    view.update(66, vec(Infinity, 0, 0));
    expect(calls).toHaveLength(8);
    expect(manta.root.position.toArray()).toEqual(before);
    expect(view.root.children).toHaveLength(2);
  });

  it('keeps the open-water horizontal span in view at desktop, square and portrait ratios', () => {
    for (const aspect of [16 / 9, 1, 9 / 16]) {
      const framing = openWaterFraming(aspect);
      const camera = new THREE.PerspectiveCamera(framing.fov, aspect, 0.1, 70);
      camera.position.z = 14.8 * framing.scale;
      camera.updateMatrixWorld();
      for (const x of [-9.7, 9.7]) {
        const projected = new THREE.Vector3(x, 0, 0).project(camera);
        expect(Math.abs(projected.x)).toBeLessThan(1);
      }
    }
    for (const aspect of [NaN, Infinity, 0, -1, 0.01]) {
      const framing = openWaterFraming(aspect);
      expect(Number.isFinite(framing.scale)).toBe(true);
      expect(framing.scale).toBeGreaterThanOrEqual(1);
      expect(framing.scale).toBeLessThanOrEqual(3);
    }
  });
});

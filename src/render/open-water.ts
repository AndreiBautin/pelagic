import * as THREE from 'three';
import { OpenWater, type CompanionPose } from '../simulation/open-water';
import type { Vec3 } from '../simulation/math';

export interface Swimmer {
  readonly root: THREE.Group;
  update(time: number): void;
}

/** Composition owns world transforms; each model owns only local articulation. */
export class OpenWaterView {
  readonly root = new THREE.Group();
  private readonly life: OpenWater;
  private readonly manta: Swimmer;
  private readonly hammerhead: Swimmer;
  private readonly forward = new THREE.Vector3(0, 0, 1);
  private readonly heading = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly roll = new THREE.Quaternion();

  constructor(manta: Swimmer, hammerhead: Swimmer, random: () => number) {
    this.life = new OpenWater(random);
    this.manta = manta;
    this.hammerhead = hammerhead;
    this.root.name = 'open-water-companions';
    manta.root.userData.species = 'manta';
    hammerhead.root.userData.species = 'hammerhead';
    this.root.add(manta.root, hammerhead.root);
  }

  seeds(): { phase: number; heightPhase: number } {
    return { phase: this.life.phase, heightPhase: this.life.heightPhase };
  }

  update(
    time: number,
    center: Vec3,
    driven?: { manta: CompanionPose; hammerhead: CompanionPose } | null,
  ): void {
    if (!driven) {
      if (!this.life.sample(time, center)) return;
      this.apply(this.manta, this.life.manta, time);
      this.apply(this.hammerhead, this.life.hammerhead, time);
      return;
    }
    this.apply(this.manta, driven.manta, time);
    this.apply(this.hammerhead, driven.hammerhead, time);
  }

  private apply(model: Swimmer, pose: CompanionPose, time: number): void {
    model.update(time);
    model.root.position.set(pose.position.x, pose.position.y, pose.position.z);
    model.root.scale.setScalar(pose.scale);
    this.heading.set(pose.heading.x, pose.heading.y, pose.heading.z);
    this.roll.setFromAxisAngle(this.forward, pose.bank);
    this.side.crossVectors(this.worldUp, this.heading).normalize();
    this.up.crossVectors(this.heading, this.side);
    this.basis.makeBasis(this.side, this.up, this.heading);
    model.root.quaternion.setFromRotationMatrix(this.basis).multiply(this.roll);
  }
}

/** Preserve horizontal breathing room on portrait and square viewports. */
export function openWaterFraming(aspect: number): {
  fov: number;
  scale: number;
} {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
  const fov = ratio < 0.8 ? 58 : 42;
  const scale = Math.max(
    1,
    Math.min(
      3,
      ((1.8 / ratio) * Math.tan((42 * Math.PI) / 360)) /
        Math.tan((fov * Math.PI) / 360),
    ),
  );
  return { fov, scale };
}

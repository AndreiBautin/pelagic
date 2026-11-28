import { vec, type Vec3 } from './math';

export interface CompanionPose {
  readonly species: 'manta' | 'hammerhead';
  readonly position: Vec3;
  readonly heading: Vec3;
  readonly scale: number;
  bank: number;
}

const pose = (
  species: CompanionPose['species'],
  scale: number,
): CompanionPose => ({
  species,
  position: vec(),
  heading: vec(0, 0, 1),
  bank: 0,
  scale,
});

/** Authored companion sample shared by the scenic loop and the swim home pose. */
export function sampleScenicCompanion(
  animal: CompanionPose,
  time: number,
  phase: number,
  heightPhase: number,
  center: Vec3,
): void {
  const angle = time * 0.09 + phase;
  if (animal.species === 'manta') {
    place(animal, angle + Math.PI, 5.5, 5.1, 0.05, 0.3, heightPhase, center);
  } else {
    place(animal, angle + 0.65, 6.5, 5.4, -1.65, 0.22, heightPhase, center);
  }
}

/** Exactly two authored open-water paths; no tank bounds or population system. */
export class OpenWater {
  readonly manta = pose('manta', 1.05);
  readonly hammerhead = pose('hammerhead', 1.45);
  /** Path phase, exposed so a swim snapshot can return to the same loop. */
  readonly phase: number;
  /** Vertical phase, paired with `phase` for the authored rise. */
  readonly heightPhase: number;

  constructor(random: () => number) {
    this.phase = (random() - 0.5) * 0.12;
    this.heightPhase = random() * Math.PI * 2;
    this.sample(0, vec());
  }

  /** Absolute simulation time makes pose independent of render rate or pauses. */
  sample(time: number, center: Vec3): boolean {
    if (
      !Number.isFinite(time) ||
      time < 0 ||
      !Number.isFinite(center.x) ||
      !Number.isFinite(center.y) ||
      !Number.isFinite(center.z)
    )
      return false;
    sampleScenicCompanion(
      this.manta,
      time,
      this.phase,
      this.heightPhase,
      center,
    );
    sampleScenicCompanion(
      this.hammerhead,
      time,
      this.phase,
      this.heightPhase,
      center,
    );
    return true;
  }
}

function place(
  animal: CompanionPose,
  angle: number,
  radiusX: number,
  radiusZ: number,
  level: number,
  rise: number,
  heightPhase: number,
  center: Vec3,
): void {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  animal.position.x = center.x + radiusX * cos;
  animal.position.y =
    center.y + level + rise * Math.sin(angle * 2 + heightPhase);
  animal.position.z = center.z + radiusZ * sin;
  const dx = -radiusX * sin;
  const dy = rise * 2 * Math.cos(angle * 2 + heightPhase);
  const dz = radiusZ * cos;
  const length = Math.hypot(dx, dy, dz);
  animal.heading.x = dx / length;
  animal.heading.y = dy / length;
  animal.heading.z = dz / length;
  animal.bank = animal.species === 'manta' ? -0.13 + sin * 0.07 : -0.08;
}

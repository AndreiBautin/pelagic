import type { CompanionPose } from '../simulation/open-water';
import type { SwimAnimal } from '../simulation/swim';

export function poseFrom(
  species: CompanionPose['species'],
  animal: SwimAnimal,
  scale: number,
): CompanionPose {
  return {
    species,
    position: { x: animal.x, y: animal.y, z: animal.z },
    heading: { x: animal.hx, y: animal.hy, z: animal.hz },
    bank: animal.bank,
    scale,
  };
}

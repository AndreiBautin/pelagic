import * as THREE from 'three';
import {
  MANTA,
  buildDetail,
  buildDisc,
  buildTail,
  tailCenter,
  type MantaShape,
  type MeshData,
} from './manta-geometry';
import { skinFragment, skinVertex, tailVertex } from './manta-shaders';
import { buildSpectralCloud } from './manta-spectral-geometry';
import { cloudFragment, cloudVertex } from './manta-spectral-shaders';

/** The scene's shared structural uniforms (same objects, never copied). */
export interface MantaUniforms {
  uTime: { value: number };
  uGlow: { value: number };
  uPulseAge: { value: number };
  uTint: { value: THREE.Color };
  uPixelRatio: { value: number };
  uViewportHeight: { value: number };
}

/** Margin for wing and tail motion beyond the rest bounds. */
export const MANTA_MOTION_MARGIN = 0.9;

/**
 * Draw order inside the manta: translucent tissue first, then the additive
 * cloud over it. (Global: the jellyfish bell uses 3..7.)
 */
export const MANTA_RENDER_ORDER = { skin: 1, cloud: 2 } as const;

/** Random values the constructor draws from the caller, always exactly. */
export const MANTA_RANDOM_DRAWS = 7;

/**
 * Manta ray companion in the SPECTRAL BLOOM style: a dense seeded cloud of
 * soft cyan/turquoise/lilac light points sampled through the actual disc,
 * head, fin and tail, over quiet translucent tissue (one closed mirrored
 * disc, a head mesh with cephalic lobes, eyes and dorsal fin, and a whip
 * tail). Four draws.
 *
 * Local frame: forward +Z, up +Y. The owner positions, orients and scales
 * `root`; this class never touches the root transform and runs no loop.
 * `update(time)` only advances the local swim phase (a uniform), so it
 * allocates nothing. The owner's scene traversal disposes GPU resources.
 */
export class MantaRay {
  readonly root = new THREE.Group();
  private readonly swim: { value: number };
  private readonly phase: number;

  constructor(uniforms: MantaUniforms, random: () => number) {
    this.root.name = 'manta-ray';
    // Seeded individuality: exactly MANTA_RANDOM_DRAWS caller values.
    const shape: MantaShape = {
      span: 0.98 + random() * 0.04,
      lobeCurl: random(),
      tail: 0.96 + random() * 0.06,
      patch: random(),
    };
    this.phase = random() * 20;
    const seed = random() * 17;
    const cloudSeed = random() * 97;
    this.swim = { value: this.phaseAt(uniforms.uTime.value) };

    const shared = {
      uTime: uniforms.uTime,
      uGlow: uniforms.uGlow,
      uPulseAge: uniforms.uPulseAge,
      uTint: uniforms.uTint,
      uPixelRatio: uniforms.uPixelRatio,
      uViewportHeight: uniforms.uViewportHeight,
      uSwim: this.swim,
      uSeed: { value: seed },
      uHalfSpan: { value: MANTA.halfSpan * shape.span },
      uPatch: { value: shape.patch },
      uTailLength: {
        value: tailCenter(1, shape).z - tailCenter(0, shape).z,
      },
    };
    const skin = (vertexShader: string) => {
      const material = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader: skinFragment,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        premultipliedAlpha: true,
      });
      // One draw per layer; faces are shaded by gl_FrontFacing instead.
      material.forceSinglePass = true;
      return material;
    };
    const bodyMaterial = skin(skinVertex);
    this.add(buildDisc(shape), bodyMaterial, 'manta-disc');
    this.add(buildDetail(shape), bodyMaterial, 'manta-head');
    this.add(buildTail(shape), skin(tailVertex), 'manta-tail');

    const cloud = buildSpectralCloud(cloudSeed, shape);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(cloud.positions, 3),
    );
    geometry.setAttribute(
      'normal',
      new THREE.BufferAttribute(cloud.normals, 3),
    );
    geometry.setAttribute('aCloud', new THREE.BufferAttribute(cloud.cloud, 4));
    geometry.setDrawRange(0, cloud.count);
    this.bound(geometry);
    const points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: cloudVertex,
        fragmentShader: cloudFragment,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        premultipliedAlpha: true,
      }),
    );
    points.name = 'manta-spectral-cloud';
    points.renderOrder = MANTA_RENDER_ORDER.cloud;
    this.root.add(points);
  }

  /** Advance local articulation only. Non-finite times are ignored. */
  update(time: number): void {
    if (Number.isFinite(time)) this.swim.value = this.phaseAt(time);
  }

  private phaseAt(time: number): number {
    return Number.isFinite(time) ? time + this.phase : this.phase;
  }

  private bound(geometry: THREE.BufferGeometry): void {
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += MANTA_MOTION_MARGIN;
  }

  private add(
    data: MeshData,
    material: THREE.ShaderMaterial,
    name: string,
  ): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(data.positions, 3),
    );
    geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geometry.setAttribute(
      'aSurface',
      new THREE.BufferAttribute(data.surface, 3),
    );
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    this.bound(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.renderOrder = MANTA_RENDER_ORDER.skin;
    this.root.add(mesh);
  }
}

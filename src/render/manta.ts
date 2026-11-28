import * as THREE from 'three';
import {
  MANTA,
  buildDetail,
  buildDisc,
  buildSparkles,
  buildTail,
  tailCenter,
  type MantaShape,
  type MeshData,
} from './manta-geometry';
import {
  skinFragment,
  skinVertex,
  sparkleFragment,
  sparkleVertex,
  tailVertex,
} from './manta-shaders';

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
 * Manta ray companion: one closed, mirrored disc (wings and domed body),
 * a head detail mesh (cephalic lobes, eyes, dorsal fin), a whip tail and
 * sparse dorsal specks. Four draws.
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
    // Seeded individuality, consumed only here.
    const shape: MantaShape = {
      span: 0.98 + random() * 0.04,
      lobeCurl: random(),
      tail: 0.96 + random() * 0.06,
      patch: random(),
    };
    this.phase = random() * 20;
    const seed = random() * 17;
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
    const skin = (vertexShader: string) =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader: skinFragment,
        uniforms: shared,
        side: THREE.FrontSide,
      });
    const bodyMaterial = skin(skinVertex);
    this.add(buildDisc(shape), bodyMaterial, 'manta-disc');
    this.add(buildDetail(shape), bodyMaterial, 'manta-head');
    this.add(buildTail(shape), skin(tailVertex), 'manta-tail');

    const sparkles = buildSparkles(random, shape);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(sparkles.positions, 3),
    );
    geometry.setAttribute(
      'normal',
      new THREE.BufferAttribute(sparkles.normals, 3),
    );
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(sparkles.seed, 3));
    this.bound(geometry);
    const points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: sparkleVertex,
        fragmentShader: sparkleFragment,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        premultipliedAlpha: true,
      }),
    );
    points.name = 'manta-sparkles';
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
    this.root.add(mesh);
  }
}

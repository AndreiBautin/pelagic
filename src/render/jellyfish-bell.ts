import * as THREE from 'three';
import {
  BELL_RESOLUTION,
  RIM_T,
  addGonads,
  addManubrium,
  addRhopalia,
  exumbrella,
  revolve,
  skirtPoint,
  subumbrella,
  type BellShape,
  type Grid,
  type OrganMesh,
} from './jellyfish-bell-geometry';
import * as bellShaders from './jellyfish-bell-shaders';
import { createBloomPoints } from './jellyfish-bloom';

export interface BellUniforms {
  uTime: { value: number };
  uGlow: { value: number };
  uPulseAge: { value: number };
  uTint: { value: THREE.Color };
  uPixelRatio: { value: number };
  uViewportHeight?: { value: number };
}

/**
 * Draw order inside the hero: lining, organs, skirt, the outer lens, then
 * the additive SPECTRAL BLOOM cloud over all translucent tissue.
 */
export const BELL_RENDER_ORDER = {
  subumbrella: 3,
  organs: 4,
  skirt: 5,
  exumbrella: 6,
  bloom: 7,
} as const;

/**
 * The hero jellyfish's umbrella in the SPECTRAL BLOOM style: a seeded cloud
 * of soft luminous points (shell, mesoglea, canal skeleton, margin, skirt,
 * dissolving specks and gonads) carries the form, over restrained
 * translucent tissue: a lobed exumbrella lens, a faint canal-lined
 * subumbrella, a fluted lappet skirt and subdued inner anatomy.
 *
 * All geometry is built once here; the owner adds `root` to the scene and
 * copies creature position and contraction scale onto it every frame. Time
 * and response come only from the shared uniforms. The owner disposes GPU
 * resources by traversal.
 */
export class JellyfishBell {
  readonly root = new THREE.Group();

  constructor(uniforms: BellUniforms, random: () => number) {
    this.root.name = 'jellyfish-bell';
    const shape: BellShape = { lobePhase: (random() - 0.5) * 0.6 };
    const seed = { value: random() * 97 };
    const gonadPhases = [random(), random(), random(), random()].map(
      (r) => r * Math.PI * 2,
    );
    const shared = {
      uTime: uniforms.uTime,
      uGlow: uniforms.uGlow,
      uPulseAge: uniforms.uPulseAge,
      uTint: uniforms.uTint,
      uPixelRatio: uniforms.uPixelRatio,
      uViewportHeight: uniforms.uViewportHeight ?? { value: 900 },
      uSeed: seed,
    };
    const material = (
      vertexShader: string,
      fragmentShader: string,
    ): THREE.ShaderMaterial => {
      const m = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        premultipliedAlpha: true,
      });
      // One draw per layer; faces are shaded by gl_FrontFacing instead.
      m.forceSinglePass = true;
      return m;
    };
    const { exumbrella: ex, subumbrella: su, skirt } = BELL_RESOLUTION;

    const lining = this.surface(
      revolve(
        (a, t) => subumbrella(a, t, shape),
        su.radial,
        su.rows,
        0,
        0.975,
        'bell',
      ),
      material(bellShaders.bellVertex, bellShaders.subumbrellaFragment),
      BELL_RENDER_ORDER.subumbrella,
    );
    lining.name = 'subumbrella';

    const organs: OrganMesh = {
      positions: [],
      normals: [],
      part: [],
      along: [],
      around: [],
      indices: [],
    };
    addGonads(organs, gonadPhases, shape);
    addManubrium(organs);
    addRhopalia(organs, shape);
    const organGeometry = new THREE.BufferGeometry();
    organGeometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(organs.positions, 3),
    );
    organGeometry.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(organs.normals, 3),
    );
    organGeometry.setAttribute(
      'aPart',
      new THREE.Float32BufferAttribute(organs.part, 1),
    );
    organGeometry.setAttribute(
      'aAlong',
      new THREE.Float32BufferAttribute(organs.along, 1),
    );
    organGeometry.setAttribute(
      'aAround',
      new THREE.Float32BufferAttribute(organs.around, 1),
    );
    organGeometry.setIndex(organs.indices);
    organGeometry.computeBoundingSphere();
    const organMesh = new THREE.Mesh(
      organGeometry,
      material(bellShaders.organVertex, bellShaders.organFragment),
    );
    organMesh.name = 'anatomy';
    organMesh.renderOrder = BELL_RENDER_ORDER.organs;
    this.root.add(organMesh);

    this.surface(
      revolve(
        (a, s) => skirtPoint(a, s, shape),
        skirt.radial,
        skirt.rows,
        0,
        1,
        'axis',
      ),
      material(bellShaders.skirtVertex, bellShaders.skirtFragment),
      BELL_RENDER_ORDER.skirt,
    ).name = 'skirt';

    this.surface(
      revolve(
        (a, t) => exumbrella(a, t, shape),
        ex.radial,
        ex.rows,
        0,
        1,
        'bell',
      ),
      material(bellShaders.bellVertex, bellShaders.exumbrellaFragment),
      BELL_RENDER_ORDER.exumbrella,
    ).name = 'exumbrella';

    // Derived from the existing seed draw, so the caller's random sequence
    // (and everything built after the bell) is unchanged.
    const bloom = createBloomPoints(shared, seed.value, shape);
    bloom.renderOrder = BELL_RENDER_ORDER.bloom;
    this.root.add(bloom);
  }

  private surface(
    grid: Grid,
    material: THREE.ShaderMaterial,
    renderOrder: number,
  ): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(grid.positions, 3),
    );
    geometry.setAttribute('normal', new THREE.BufferAttribute(grid.normals, 3));
    geometry.setAttribute('aBell', new THREE.BufferAttribute(grid.coords, 2));
    geometry.setIndex(new THREE.BufferAttribute(grid.indices, 1));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = renderOrder;
    this.root.add(mesh);
    return mesh;
  }
}

/** Where the marginal tentacles attach in bell-local space. */
export const TENTACLE_RIM_T = RIM_T;

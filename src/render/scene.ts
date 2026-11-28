import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Creature, type Filament } from '../simulation/creature';
import { bellPoint, seededRandom } from '../simulation/math';
import { log } from '../platform/logger';
import { requestPngDownload, type CaptureResult } from '../platform/capture';
import * as shaders from './shaders';
import { backdropClearColor } from './backdrop';
import { OceanLife } from '../simulation/ocean';
import { OceanRenderer } from './ocean';

/** Flat display colour behind the encounter. */
export const BACKDROP = 0x030907;
const EXPOSURE = 1.15;
/** One composition: the hero jellyfish centred, its companions around it. */
const VIEW = {
  position: new THREE.Vector3(3, 1.2, 10),
  target: new THREE.Vector3(0, -0.8, 0),
};
type Tube = {
  filament: Filament;
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  normals: Float32Array;
  sides: number;
};
export class OceanScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(39, 1, 0.1, 80);
  readonly scene = new THREE.Scene();
  readonly controls: OrbitControls;
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly creatureRoot = new THREE.Group();
  readonly heroGroup = new THREE.Group();
  readonly ocean: OceanLife;
  ecosystem = false;
  private oceanRenderer: OceanRenderer | undefined;
  readonly bellRoot = new THREE.Group();
  readonly uniforms = {
    uTime: { value: 0 },
    uGlow: { value: 1 },
    uPulseAge: { value: 100 },
    uTint: { value: new THREE.Color(0.12, 0.72, 1) },
  };
  private readonly tubes: Tube[] = [];
  private readonly rings: THREE.Mesh<
    THREE.RingGeometry,
    THREE.MeshBasicMaterial
  >[] = [];
  private readonly light: THREE.Sprite;
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly pointer = new THREE.Vector2();
  private readonly point = new THREE.Vector3();
  private readonly pixelRatio = { value: 1 };
  private strandDust:
    | {
        geometry: THREE.BufferGeometry;
        positions: Float32Array;
        offsets: Float32Array;
        filament: Uint16Array;
        node: Uint16Array;
      }
    | undefined;
  private width = 1;
  private height = 1;
  readonly canvas: HTMLCanvasElement;
  readonly creature: Creature;
  constructor(
    canvas: HTMLCanvasElement,
    creature: Creature,
    random: () => number,
    pixelRatio: number,
    ocean: OceanLife,
  ) {
    this.ocean = ocean;
    this.canvas = canvas;
    this.creature = creature;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(pixelRatio);
    this.pixelRatio.value = this.renderer.getPixelRatio();
    const [r, g, b] = backdropClearColor(BACKDROP, EXPOSURE);
    this.renderer.setClearColor(
      new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace),
    );
    // RenderPass clears before renderer.render updates the target's colour
    // space. A scene background clears again in the active linear HDR target,
    // so the display-encoded canvas clear is never tone-mapped a second time.
    this.scene.background = new THREE.Color().setRGB(
      r,
      g,
      b,
      THREE.LinearSRGBColorSpace,
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.debug.onShaderError = () => {
      log('renderer.shader_error', {}, 'error');
      throw new Error('Shader compilation failed');
    };
    this.camera.position.copy(VIEW.position);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(VIEW.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.zoomSpeed = 0.8;
    this.controls.rotateSpeed = 0.7;
    // Close enough to study the bell, far enough to take in the school.
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 22;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = 2.65;
    // The camera moves only when the visitor drags or zooms.
    this.controls.autoRotate = false;
    this.scene.add(this.heroGroup);
    this.heroGroup.add(this.creatureRoot);
    this.creatureRoot.add(this.bellRoot);
    this.makeBell();
    this.makeAnatomy();
    this.makeBellDust();
    this.makeFilaments();
    this.makeStrandDust();
    this.makeParticles(random);
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.99, 1.0, 160),
        new THREE.MeshBasicMaterial({
          color: 0x66cfff,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      ring.visible = false;
      this.scene.add(ring);
      this.rings.push(ring);
    }
    const glow = this.glowTexture();
    this.light = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: 0x9beaff,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.light.scale.setScalar(0.42);
    this.light.visible = false;
    this.scene.add(this.light);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.55, 0.5);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.controls.update();
  }
  private glowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(220,250,255,1)');
      gradient.addColorStop(0.12, 'rgba(120,220,255,0.65)');
      gradient.addColorStop(0.4, 'rgba(80,160,255,0.12)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(canvas);
  }
  private makeBell(): void {
    const radial = 192,
      vertical = 72;
    const positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    for (let j = 0; j <= vertical; j++)
      for (let i = 0; i <= radial; i++) {
        const u = i / radial,
          v = j / vertical,
          p = bellPoint(u * Math.PI * 2, v);
        positions.push(p.x, p.y, p.z);
        uvs.push(u, v);
        if (j < vertical && i < radial) {
          const a = j * (radial + 1) + i,
            b = a + radial + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const material = new THREE.ShaderMaterial({
      vertexShader: shaders.tissueVertex,
      fragmentShader: shaders.heroBellFragment,
      uniforms: { ...this.uniforms, uInner: { value: 1 } },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bell = new THREE.Mesh(geometry, material);
    bell.renderOrder = 4;
    this.bellRoot.add(bell);
    const inner = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: shaders.tissueVertex,
        fragmentShader: shaders.heroBellFragment,
        uniforms: { ...this.uniforms, uInner: { value: 0.35 } },
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    inner.scale.set(0.95, 0.91, 0.95);
    inner.position.y = 0.015;
    inner.renderOrder = 3;
    this.bellRoot.add(inner);
    // The marginal canal follows the actual scalloped edge of the bell.
    const edge = Array.from({ length: 193 }, (_, i) => {
      const p = bellPoint((i / 192) * Math.PI * 2, 0.99);
      return new THREE.Vector3(p.x, p.y, p.z);
    });
    const ring = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(edge),
        192,
        0.006,
        5,
        false,
      ),
      new THREE.MeshBasicMaterial({
        color: 0x6bbce3,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    ring.renderOrder = 5;
    this.bellRoot.add(ring);
  }
  private makeAnatomy(): void {
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const points = Array.from({ length: 81 }, (_, j) => {
        const a = (j / 80) * Math.PI * 2;
        const radius = 0.19 + 0.055 * Math.cos(a * 3);
        return new THREE.Vector3(
          Math.cos(angle) * 0.27 + Math.cos(a) * radius,
          0.55 + Math.sin(a * 2) * 0.075,
          Math.sin(angle) * 0.27 + Math.sin(a) * radius,
        );
      });
      const material = new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x9f76de : 0x7a8fe8,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const organ = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(points),
          80,
          0.012,
          6,
          false,
        ),
        material,
      );
      organ.renderOrder = 2;
      this.bellRoot.add(organ);
    }
    for (let i = 0; i < 16; i++) {
      const points = Array.from({ length: 42 }, (_, j) => {
        const t = j / 41,
          angle = (i / 16) * Math.PI * 2 + Math.sin(t * 4) * 0.014;
        const p = bellPoint(angle, t);
        return new THREE.Vector3(p.x * 0.97, p.y * 0.97, p.z * 0.97);
      });
      const canal = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(points),
          40,
          0.004,
          4,
          false,
        ),
        new THREE.MeshBasicMaterial({
          color: i % 3 ? 0x368ab5 : 0x9371ce,
          transparent: true,
          opacity: 0.4,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      canal.renderOrder = 2;
      this.bellRoot.add(canal);
    }
  }
  private dustMaterial(vertexShader: string): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: shaders.dustFragment,
      uniforms: {
        uTime: this.uniforms.uTime,
        uGlow: this.uniforms.uGlow,
        uPulseAge: this.uniforms.uPulseAge,
        uTint: this.uniforms.uTint,
        uPixelRatio: this.pixelRatio,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }
  /** Luminous point dust over the bell and around the four gonads. */
  private makeBellDust(): void {
    const random = seededRandom(0x5e11),
      bell = 2200,
      gonads = 360,
      count = bell + gonads,
      span = 1 - Math.cos(1.77);
    const positions = new Float32Array(count * 3),
      uvs = new Float32Array(count * 2),
      seeds = new Float32Array(count),
      kinds = new Float32Array(count);
    for (let i = 0; i < bell; i++) {
      // Even over the cap's area, with a quarter gathered on the margin.
      const u = random(),
        t =
          random() < 0.25
            ? 0.86 + random() * 0.14
            : Math.acos(1 - random() * span) / 1.77,
        p = bellPoint(u * Math.PI * 2, t),
        lift = 1 + (random() - 0.5) * 0.012;
      positions.set([p.x * lift, p.y, p.z * lift], i * 3);
      uvs.set([u, t], i * 2);
      seeds[i] = random();
    }
    for (let i = 0; i < gonads; i++) {
      const k = bell + i,
        angle = ((i % 4) / 4) * Math.PI * 2 + Math.PI / 4,
        a = random() * Math.PI * 2,
        radius = 0.19 + 0.055 * Math.cos(a * 3),
        jitter = () => (random() - 0.5) * 0.03;
      positions.set(
        [
          Math.cos(angle) * 0.27 + Math.cos(a) * radius + jitter(),
          0.55 + Math.sin(a * 2) * 0.075 + jitter(),
          Math.sin(angle) * 0.27 + Math.sin(a) * radius + jitter(),
        ],
        k * 3,
      );
      uvs.set([0, 0.6], k * 2);
      seeds[k] = random();
      kinds[k] = 1;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    const dust = new THREE.Points(
      geometry,
      this.dustMaterial(shaders.bellDustVertex),
    );
    dust.renderOrder = 5;
    this.bellRoot.add(dust);
  }
  /** Fine beads riding every simulated tentacle and oral arm chain. */
  private makeStrandDust(): void {
    const random = seededRandom(0x7e47),
      filaments = this.creature.filaments;
    let count = 0;
    for (const f of filaments) count += f.points.length * (f.oral ? 3 : 1);
    const positions = new Float32Array(count * 3),
      offsets = new Float32Array(count * 3),
      along = new Float32Array(count),
      seeds = new Float32Array(count),
      kinds = new Float32Array(count),
      filament = new Uint16Array(count),
      node = new Uint16Array(count);
    let k = 0;
    filaments.forEach((f, index) => {
      const n = f.points.length;
      for (let j = 0; j < n; j++)
        for (let copy = 0; copy < (f.oral ? 3 : 1); copy++, k++) {
          const spread = f.oral ? 0.11 : 0.005;
          offsets.set(
            [
              (random() - 0.5) * spread * 2,
              (random() - 0.5) * spread,
              (random() - 0.5) * spread * 2,
            ],
            k * 3,
          );
          along[k] = j / (n - 1);
          seeds[k] = random();
          kinds[k] = f.oral ? 1 : 0;
          filament[k] = index;
          node[k] = j;
        }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    geometry.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    const dust = new THREE.Points(
      geometry,
      this.dustMaterial(shaders.strandDustVertex),
    );
    dust.frustumCulled = false;
    dust.renderOrder = 3;
    this.heroGroup.add(dust);
    this.strandDust = { geometry, positions, offsets, filament, node };
  }
  private updateStrandDust(time: number): void {
    const dust = this.strandDust;
    if (!dust) return;
    const { positions, offsets, filament, node } = dust,
      filaments = this.creature.filaments;
    for (let k = 0; k < filament.length; k++) {
      const f = filaments[filament[k]!]!,
        j = node[k]!,
        p = f.points[j]!,
        t = j / (f.points.length - 1),
        taper = Math.max(0.15, Math.pow(1 - t, 0.65)),
        bulge = Math.sin(t * Math.PI);
      // Oral beads follow the same artistic curl as the ribbon surfaces.
      const curlX = f.oral
          ? Math.sin(t * 13 + f.angle + time * 0.4) * bulge * 0.13
          : 0,
        curlZ = f.oral
          ? Math.cos(t * 12 + f.angle + time * 0.35) * bulge * 0.1
          : 0;
      positions[k * 3] = p.x + curlX + offsets[k * 3]! * taper;
      positions[k * 3 + 1] = p.y + offsets[k * 3 + 1]! * taper;
      positions[k * 3 + 2] = p.z + curlZ + offsets[k * 3 + 2]! * taper;
    }
    dust.geometry.getAttribute('position').needsUpdate = true;
  }
  private makeFilaments(): void {
    for (let k = 0; k < this.creature.filaments.length; k++) {
      const filament = this.creature.filaments[k]!,
        sides = filament.oral ? 8 : 5,
        count = filament.points.length;
      const positions = new Float32Array(count * sides * 3),
        normals = new Float32Array(count * sides * 3),
        along = new Float32Array(count * sides),
        strand = new Float32Array(count * sides),
        indices: number[] = [];
      for (let j = 0; j < count; j++)
        for (let s = 0; s < sides; s++) {
          const index = j * sides + s;
          along[index] = j / (count - 1);
          strand[index] = k;
          if (j < count - 1) {
            const next = j * sides + ((s + 1) % sides);
            indices.push(
              index,
              index + sides,
              next,
              next,
              index + sides,
              next + sides,
            );
          }
        }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(positions, 3).setUsage(
          THREE.DynamicDrawUsage,
        ),
      );
      geometry.setAttribute(
        'normal',
        new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage),
      );
      geometry.setAttribute('along', new THREE.BufferAttribute(along, 1));
      geometry.setAttribute('strand', new THREE.BufferAttribute(strand, 1));
      geometry.setIndex(indices);
      const material = new THREE.ShaderMaterial({
        vertexShader: shaders.filamentVertex,
        fragmentShader: shaders.filamentFragment,
        uniforms: { ...this.uniforms, uOral: { value: filament.oral ? 1 : 0 } },
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = filament.oral ? 1 : 2;
      this.heroGroup.add(mesh);
      this.tubes.push({ filament, geometry, positions, normals, sides });
    }
  }
  private makeParticles(random: () => number): void {
    const count = 700,
      positions = new Float32Array(count * 3),
      sizes = new Float32Array(count),
      phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (random() - 0.5) * 30;
      positions[i * 3 + 1] = (random() - 0.5) * 20;
      positions[i * 3 + 2] = (random() - 0.5) * 25;
      sizes[i] = 0.2 + random() * 0.55;
      phases[i] = random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: shaders.particleVertex,
      fragmentShader: shaders.particleFragment,
      uniforms: {
        uTime: this.uniforms.uTime,
        uPixelRatio: this.pixelRatio,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.scene.add(new THREE.Points(geometry, material));
  }
  private updateFilaments(time: number): void {
    const tangent = new THREE.Vector3(),
      normal = new THREE.Vector3(),
      binormal = new THREE.Vector3(),
      up = new THREE.Vector3(0, 0, 1);
    for (const tube of this.tubes) {
      const { filament, positions, normals, sides, geometry } = tube,
        { points, oral, angle } = filament;
      for (let j = 0; j < points.length; j++) {
        const p = points[j]!,
          a = points[Math.max(0, j - 1)]!,
          b = points[Math.min(points.length - 1, j + 1)]!;
        tangent.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
        normal.crossVectors(tangent, up).normalize();
        if (normal.lengthSq() < 0.1) normal.set(1, 0, 0);
        binormal.crossVectors(tangent, normal).normalize();
        const t = j / (points.length - 1),
          taper = Math.max(0.07, Math.pow(1 - t, 0.65));
        const radius = oral
          ? (0.055 + Math.sin(t * 24 + angle + time * 0.7) * 0.018) * taper
          : 0.0065 * taper;
        const twist = oral ? t * 15 + angle + Math.sin(time * 0.3) * 0.2 : 0;
        for (let s = 0; s < sides; s++) {
          const theta = (s / sides) * Math.PI * 2 + twist,
            c = Math.cos(theta),
            d = Math.sin(theta);
          const wide = oral ? 2.1 + Math.sin(t * 51 + time * 0.5) * 0.75 : 1;
          const nx = normal.x * c * wide + binormal.x * d * (oral ? 0.25 : 1),
            ny = normal.y * c * wide + binormal.y * d * (oral ? 0.25 : 1),
            nz = normal.z * c * wide + binormal.z * d * (oral ? 0.25 : 1);
          const index = (j * sides + s) * 3;
          const curl = oral
            ? Math.sin(t * 13 + angle + time * 0.4) *
              Math.sin(t * Math.PI) *
              0.13
            : 0;
          positions[index] = p.x + nx * radius + curl;
          positions[index + 1] = p.y + ny * radius;
          positions[index + 2] =
            p.z +
            nz * radius +
            (oral
              ? Math.cos(t * 12 + angle + time * 0.35) *
                Math.sin(t * Math.PI) *
                0.1
              : 0);
          normals[index] = normal.x * c + binormal.x * d;
          normals[index + 1] = normal.y * c + binormal.y * d;
          normals[index + 2] = normal.z * c + binormal.z * d;
        }
      }
      geometry.getAttribute('position').needsUpdate = true;
      geometry.getAttribute('normal').needsUpdate = true;
    }
    this.updateStrandDust(time);
  }
  resize(
    width: number,
    height: number,
    ratio = this.renderer.getPixelRatio(),
  ): void {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.clearViewOffset();
    this.camera.fov = width / height < 0.8 ? 53 : 39;
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.pixelRatio.value = ratio;
  }
  pointAt(clientX: number, clientY: number): THREE.Vector3 {
    this.pointer.set(
      (clientX / this.width) * 2 - 1,
      (-clientY / this.height) * 2 + 1,
    );
    this.ray.setFromCamera(this.pointer, this.camera);
    this.camera.getWorldDirection(this.plane.normal);
    this.plane.constant = 0;
    this.ray.ray.intersectPlane(this.plane, this.point);
    return this.point;
  }
  setLight(point: { x: number; y: number; z: number }, visible: boolean): void {
    this.light.position.set(point.x, point.y, point.z);
    this.light.visible = visible;
  }
  render(): void {
    const c = this.creature;
    this.uniforms.uTime.value = c.time;
    this.uniforms.uPulseAge.value = c.time - c.responseTime;
    this.creatureRoot.position.set(c.position.x, c.position.y, c.position.z);
    const scale = c.scale;
    this.bellRoot.scale.set(scale.x, scale.y, scale.z);
    this.updateFilaments(c.time);
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i]!,
        ripple = c.ripples[i];
      ring.visible = !!ripple;
      if (!ripple) continue;
      const age = c.time - ripple.start,
        radius = Math.max(0.01, age * 3.8);
      ring.position.set(ripple.origin.x, ripple.origin.y, ripple.origin.z);
      ring.quaternion.copy(this.camera.quaternion);
      ring.scale.setScalar(radius);
      ring.material.opacity = Math.exp(-age * 1.6) * 0.3;
    }
    if (this.ecosystem) this.oceanRenderer?.update();
    this.controls.update();
    this.composer.render();
  }
  /**
   * Shows the companions around the hero. The hero keeps its full scale and
   * place and the camera is never moved, so enabling life cannot jump the view.
   */
  setEcosystem(enabled: boolean): void {
    this.ecosystem = enabled;
    if (enabled) {
      this.ocean.seedIfEmpty();
      this.oceanRenderer ??= new OceanRenderer(this.scene, this.ocean);
      this.creature.attracted = false;
      this.setLight(this.creature.position, false);
    }
    if (this.oceanRenderer) this.oceanRenderer.root.visible = enabled;
  }
  resetCamera(): void {
    this.camera.position.copy(VIEW.position);
    this.controls.target.copy(VIEW.target);
    this.controls.update();
  }
  capture(): CaptureResult {
    try {
      this.render();
    } catch {
      return { status: 'unavailable', reason: 'encode' };
    }
    return requestPngDownload(this.canvas, document);
  }
  dispose(): void {
    this.controls.dispose();
    this.composer.dispose();
    this.bloom.dispose();
    this.scene.traverse((object) => {
      if (
        object instanceof THREE.Mesh ||
        object instanceof THREE.Points ||
        object instanceof THREE.LineSegments
      ) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    this.renderer.dispose();
  }
}

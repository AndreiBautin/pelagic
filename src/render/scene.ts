import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { Creature } from '../simulation/creature';
import { log } from '../platform/logger';
import { requestPngDownload, type CaptureResult } from '../platform/capture';
import { backdropClearColor } from './backdrop';
import { JellyfishBell } from './jellyfish-bell';
import { JellyfishFilaments } from './jellyfish-filaments';
import { particleVertex, particleFragment } from './shaders';
import { forkRandom } from '../simulation/math';
import { MantaRay } from './manta';
import { Hammerhead } from './hammerhead';
import { OpenWaterView, openWaterFraming } from './open-water';
import type { CompanionPose } from '../simulation/open-water';
import type { SwimSpecies } from '../simulation/swim';

export const BACKDROP = 0x030907;
const EXPOSURE = 1.25;
const VIEW = {
  position: new THREE.Vector3(4.8, 4.6, 13.5),
  target: new THREE.Vector3(0, -0.85, 0),
};

/** The jellyfish and two selected companions share actual simulation time. */
export class OceanScene {
  readonly canvas: HTMLCanvasElement;
  readonly creature: Creature;
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 70);
  readonly scene = new THREE.Scene();
  readonly controls: OrbitControls;
  readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  readonly uniforms = {
    uTime: { value: 0 },
    uGlow: { value: 1 },
    uPulseAge: { value: 100 },
    uTint: { value: new THREE.Color(0.12, 0.72, 0.94) },
    uPixelRatio: { value: 1 },
    uViewportHeight: { value: 900 },
  };
  private readonly bell: JellyfishBell;
  private readonly filaments: JellyfishFilaments;
  private readonly companions: OpenWaterView;
  private readonly output: OutputPass;
  private readonly antialias: ShaderPass;
  private readonly rings: THREE.Mesh<
    THREE.RingGeometry,
    THREE.MeshBasicMaterial
  >[] = [];
  private readonly light: THREE.Sprite;
  private readonly lightTexture: THREE.CanvasTexture;
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly pointer = new THREE.Vector2();
  private readonly point = new THREE.Vector3();
  private width = 1;
  private height = 1;
  private disposed = false;
  private framingScale = 1;
  private driven: { manta: CompanionPose; hammerhead: CompanionPose } | null =
    null;
  private jellyYaw: number | null = null;
  private readonly chase = {
    active: false,
    blend: 0,
    position: new THREE.Vector3(),
    heading: new THREE.Vector3(0, 0, 1),
    behind: new THREE.Vector3(),
    look: new THREE.Vector3(),
  };
  private readonly scenicCamera = {
    ready: false,
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
  };
  constructor(
    canvas: HTMLCanvasElement,
    creature: Creature,
    random: () => number,
    pixelRatio: number,
  ) {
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
    this.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    const [r, g, b] = backdropClearColor(BACKDROP, EXPOSURE);
    const background = new THREE.Color().setRGB(
      r,
      g,
      b,
      THREE.LinearSRGBColorSpace,
    );
    this.renderer.setClearColor(background);
    // Force the clear in the active linear HDR target, before OutputPass.
    this.scene.background = background;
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
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.zoomSpeed = 0.75;
    this.controls.rotateSpeed = 0.65;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.minDistance = 3.8;
    this.controls.maxDistance = 45;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = 2.8;
    this.controls.autoRotate = false;
    this.bell = new JellyfishBell(this.uniforms, random);
    this.filaments = new JellyfishFilaments(creature, this.uniforms, random);
    let stream = 0;
    const fork = (): (() => number) => forkRandom(random, ++stream);
    this.companions = new OpenWaterView(
      new MantaRay(this.uniforms, fork()),
      new Hammerhead(this.uniforms, fork()),
      fork(),
    );
    this.bell.root.userData.species = 'jellyfish';
    this.scene.add(this.bell.root, this.filaments.root, this.companions.root);
    this.makeParticles(random);
    for (let i = 0; i < 8; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.995, 1, 128),
        new THREE.MeshBasicMaterial({
          color: 0x77d6eb,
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
    this.lightTexture = this.glowTexture();
    this.light = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.lightTexture,
        color: 0x9beaff,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.light.scale.setScalar(0.25);
    this.light.visible = false;
    this.scene.add(this.light);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.52, 0.45, 0.4);
    this.composer.addPass(this.bloom);
    this.output = new OutputPass();
    this.composer.addPass(this.output);
    // Resolve subpixel filaments after tone mapping instead of hiding edges
    // under stronger bloom. Resolution follows the adaptive physical buffer.
    this.antialias = new ShaderPass(FXAAShader);
    this.composer.addPass(this.antialias);
    this.controls.update();
  }
  private glowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(200,245,255,1)');
      gradient.addColorStop(0.15, 'rgba(100,210,240,0.4)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(canvas);
  }
  private makeParticles(random: () => number): void {
    const count = 280,
      positions = new Float32Array(count * 3),
      sizes = new Float32Array(count),
      phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (random() - 0.5) * 24;
      positions[i * 3 + 1] = (random() - 0.5) * 18;
      positions[i * 3 + 2] = (random() - 0.5) * 24;
      sizes[i] = 0.12 + random() * 0.25;
      phases[i] = random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      uniforms: {
        uTime: this.uniforms.uTime,
        uPixelRatio: this.uniforms.uPixelRatio,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.scene.add(new THREE.Points(geometry, material));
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
    this.uniforms.uPixelRatio.value = ratio;
    this.uniforms.uViewportHeight.value = height;
    this.camera.aspect = width / height;
    const framing = openWaterFraming(this.camera.aspect);
    this.camera.fov = framing.fov;
    if (framing.scale !== this.framingScale) {
      this.camera.position
        .sub(this.controls.target)
        .multiplyScalar(framing.scale / this.framingScale)
        .add(this.controls.target);
      this.framingScale = framing.scale;
      this.controls.update();
    }
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.antialias.uniforms['resolution']!.value.set(
      1 / Math.max(1, Math.round(width * ratio)),
      1 / Math.max(1, Math.round(height * ratio)),
    );
  }
  companionSeeds(): { phase: number; heightPhase: number } {
    return this.companions.seeds();
  }
  /** Raycast the visible jellyfish, manta and hammerhead. Empty water misses. */
  pickSpecies(clientX: number, clientY: number): SwimSpecies | null {
    this.pointer.set(
      (clientX / this.width) * 2 - 1,
      (-clientY / this.height) * 2 + 1,
    );
    this.ray.setFromCamera(this.pointer, this.camera);
    this.ray.params.Points.threshold = 0.45;
    const hits = this.ray.intersectObjects(
      [this.bell.root, this.companions.root],
      true,
    );
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        const species = node.userData.species;
        if (
          species === 'jellyfish' ||
          species === 'manta' ||
          species === 'hammerhead'
        )
          return species;
        node = node.parent;
      }
    }
    return null;
  }
  setSwim(options: {
    poses: { manta: CompanionPose; hammerhead: CompanionPose } | null;
    jellyYaw: number | null;
    blend: number;
    chasePosition: { x: number; y: number; z: number } | null;
    chaseHeading: { x: number; y: number; z: number } | null;
  }): void {
    this.driven = options.poses;
    this.jellyYaw = options.jellyYaw;
    const blend = Math.min(1, Math.max(0, options.blend));
    if (blend > 0 && options.chasePosition && options.chaseHeading) {
      if (!this.scenicCamera.ready) {
        this.scenicCamera.position.copy(this.camera.position);
        this.scenicCamera.target.copy(this.controls.target);
        this.scenicCamera.ready = true;
      }
      this.chase.active = true;
      this.chase.blend = blend;
      this.controls.enabled = false;
      this.chase.position.set(
        options.chasePosition.x,
        options.chasePosition.y,
        options.chasePosition.z,
      );
      this.chase.heading.set(
        options.chaseHeading.x,
        options.chaseHeading.y,
        options.chaseHeading.z,
      );
      return;
    }
    this.chase.active = false;
    this.controls.enabled = true;
    if (this.scenicCamera.ready) {
      this.camera.position.copy(this.scenicCamera.position);
      this.controls.target.copy(this.scenicCamera.target);
      this.scenicCamera.ready = false;
      this.controls.update();
    }
  }
  pointAt(clientX: number, clientY: number): THREE.Vector3 {
    this.pointer.set(
      (clientX / this.width) * 2 - 1,
      (-clientY / this.height) * 2 + 1,
    );
    this.ray.setFromCamera(this.pointer, this.camera);
    this.camera.getWorldDirection(this.plane.normal);
    this.plane.constant = -this.plane.normal.dot(this.controls.target);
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
    this.bell.root.position.set(c.position.x, c.position.y, c.position.z);
    const scale = c.scale;
    this.bell.root.scale.set(scale.x, scale.y, scale.z);
    this.bell.root.rotation.y = this.jellyYaw ?? 0;
    this.filaments.update(c.time);
    this.companions.update(c.time, c.position, this.driven);
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i]!,
        ripple = c.ripples[i];
      ring.visible = !!ripple;
      if (!ripple) continue;
      const age = c.time - ripple.start;
      ring.position.set(ripple.origin.x, ripple.origin.y, ripple.origin.z);
      ring.quaternion.copy(this.camera.quaternion);
      ring.scale.setScalar(Math.max(0.01, age * 3.8));
      ring.material.opacity = Math.exp(-age * 1.8) * 0.12;
    }
    if (this.chase.active) {
      const heading = this.chase.heading;
      if (heading.lengthSq() < 1e-4) heading.set(0, 0, 1);
      heading.normalize();
      this.chase.behind
        .copy(this.chase.position)
        .addScaledVector(heading, -7.2);
      this.chase.behind.y += 2.15;
      this.chase.look.copy(this.chase.position).addScaledVector(heading, 1.4);
      this.camera.position.lerpVectors(
        this.scenicCamera.position,
        this.chase.behind,
        this.chase.blend,
      );
      this.controls.target.lerpVectors(
        this.scenicCamera.target,
        this.chase.look,
        this.chase.blend,
      );
      this.camera.lookAt(this.controls.target);
    } else this.controls.update();
    this.composer.render();
  }
  resetCamera(): void {
    this.camera.position
      .copy(VIEW.position)
      .sub(VIEW.target)
      .multiplyScalar(this.framingScale)
      .add(VIEW.target);
    this.controls.target.copy(VIEW.target);
    this.controls.update();
    if (this.scenicCamera.ready) {
      this.scenicCamera.position.copy(this.camera.position);
      this.scenicCamera.target.copy(this.controls.target);
    }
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
    if (this.disposed) return;
    this.disposed = true;
    this.controls.dispose();
    this.composer.dispose();
    this.bloom.dispose();
    this.output.dispose();
    this.antialias.dispose();
    const geometries = new Set<THREE.BufferGeometry>(),
      materials = new Set<THREE.Material>();
    this.scene.traverse((object) => {
      if (
        object instanceof THREE.Mesh ||
        object instanceof THREE.Points ||
        object instanceof THREE.Line ||
        object instanceof THREE.Sprite
      ) {
        if ('geometry' in object) geometries.add(object.geometry);
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material])
          materials.add(material);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    this.lightTexture.dispose();
    this.renderer.dispose();
  }
}

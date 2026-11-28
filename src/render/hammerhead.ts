import * as THREE from 'three';
import { buildHammerhead, HAMMERHEAD_MOTION } from './hammerhead-geometry';
import { hammerheadFragment, hammerheadVertex } from './hammerhead-shader';
import {
  hammerheadCloudFragment,
  hammerheadCloudVertex,
  placeSpectral,
  planSpectral,
  type SpectralCloud,
} from './hammerhead-spectral';

export interface HammerheadUniforms {
  uTime: { value: number };
  uPulseAge: { value: number };
  uGlow: { value: number };
  uTint: { value: THREE.Color };
  uPixelRatio: { value: number };
  uViewportHeight: { value: number };
}

/**
 * Local hammerhead. Forward is +Z and up is +Y. The owner sets the group's
 * world pose and scale; this class only articulates the preallocated mesh.
 */
export class Hammerhead {
  readonly root = new THREE.Group();
  private readonly rest: Float32Array;
  private readonly restNormals: Float32Array;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly flex: Float32Array;
  private readonly positionAttr: THREE.BufferAttribute;
  private readonly normalAttr: THREE.BufferAttribute;
  private readonly cloud: SpectralCloud;
  private readonly cloudPositions: Float32Array;
  private readonly cloudNormals: Float32Array;
  private readonly cloudPositionAttr: THREE.BufferAttribute;
  private readonly cloudNormalAttr: THREE.BufferAttribute;

  constructor(uniforms: HammerheadUniforms, random: () => number) {
    const geometry = buildHammerhead(random);
    this.rest = geometry.positions;
    this.restNormals = geometry.normals;
    this.positions = new Float32Array(this.rest);
    this.normals = new Float32Array(this.restNormals);
    this.flex = geometry.flex;
    const buffer = new THREE.BufferGeometry();
    this.positionAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.normalAttr = new THREE.BufferAttribute(this.normals, 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    buffer.setAttribute('position', this.positionAttr);
    buffer.setAttribute('normal', this.normalAttr);
    buffer.setAttribute('aFlex', new THREE.BufferAttribute(geometry.flex, 1));
    buffer.setAttribute('aPart', new THREE.BufferAttribute(geometry.part, 1));
    buffer.setAttribute('aBindZ', new THREE.BufferAttribute(geometry.bindZ, 1));
    buffer.setAttribute('aBindY', new THREE.BufferAttribute(geometry.bindY, 1));
    buffer.setIndex(new THREE.BufferAttribute(geometry.indices, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: hammerheadVertex,
      fragmentShader: hammerheadFragment,
      uniforms: {
        uTime: uniforms.uTime,
        uPulseAge: uniforms.uPulseAge,
        uGlow: uniforms.uGlow,
        uTint: uniforms.uTint,
        uPixelRatio: uniforms.uPixelRatio,
        uViewportHeight: uniforms.uViewportHeight,
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      premultipliedAlpha: true,
    });
    material.forceSinglePass = true;
    const body = new THREE.Mesh(buffer, material);
    body.frustumCulled = false;
    body.name = 'hammerhead-body';
    this.cloud = planSpectral(geometry, random);
    this.cloudPositions = new Float32Array(this.cloud.count * 3);
    this.cloudNormals = new Float32Array(this.cloud.count * 3);
    const pointsGeometry = new THREE.BufferGeometry();
    this.cloudPositionAttr = new THREE.BufferAttribute(
      this.cloudPositions,
      3,
    ).setUsage(THREE.DynamicDrawUsage);
    this.cloudNormalAttr = new THREE.BufferAttribute(
      this.cloudNormals,
      3,
    ).setUsage(THREE.DynamicDrawUsage);
    pointsGeometry.setAttribute('position', this.cloudPositionAttr);
    pointsGeometry.setAttribute('normal', this.cloudNormalAttr);
    pointsGeometry.setAttribute(
      'aFlex',
      new THREE.BufferAttribute(this.cloud.flex, 1),
    );
    pointsGeometry.setAttribute(
      'aPart',
      new THREE.BufferAttribute(this.cloud.part, 1),
    );
    pointsGeometry.setAttribute(
      'aSeed',
      new THREE.BufferAttribute(this.cloud.seed, 1),
    );
    pointsGeometry.setAttribute(
      'aSize',
      new THREE.BufferAttribute(this.cloud.size, 1),
    );
    const cloudMaterial = new THREE.ShaderMaterial({
      vertexShader: hammerheadCloudVertex,
      fragmentShader: hammerheadCloudFragment,
      uniforms: {
        uTime: uniforms.uTime,
        uPulseAge: uniforms.uPulseAge,
        uGlow: uniforms.uGlow,
        uTint: uniforms.uTint,
        uPixelRatio: uniforms.uPixelRatio,
        uViewportHeight: uniforms.uViewportHeight,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
    });
    cloudMaterial.forceSinglePass = true;
    const points = new THREE.Points(pointsGeometry, cloudMaterial);
    points.frustumCulled = false;
    points.name = 'hammerhead-spectral';
    this.root.name = 'hammerhead';
    this.root.add(body, points);
    this.update(0);
  }

  update(time: number): void {
    const { rate, sway, sweep, peduncle } = HAMMERHEAD_MOTION;
    const theta = Math.sin(time * rate);
    const angle = theta * sweep;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    for (let i = 0; i < this.flex.length; i++) {
      const flex = this.flex[i]!;
      const restX = this.rest[i * 3]!;
      const restY = this.rest[i * 3 + 1]!;
      const restZ = this.rest[i * 3 + 2]!;
      const lateral = theta * sway * flex * flex;
      let x = restX + lateral;
      let z = restZ;
      let normalX = this.restNormals[i * 3]!;
      let normalZ = this.restNormals[i * 3 + 2]!;
      if (restZ < peduncle) {
        const offsetZ = restZ - peduncle;
        x = restX * cosine + offsetZ * sine + lateral;
        z = peduncle - restX * sine + offsetZ * cosine;
        const turnedX = normalX * cosine + normalZ * sine;
        const turnedZ = -normalX * sine + normalZ * cosine;
        normalX = turnedX;
        normalZ = turnedZ;
      }
      this.positions[i * 3] = x;
      this.positions[i * 3 + 1] = restY;
      this.positions[i * 3 + 2] = z;
      this.normals[i * 3] = normalX;
      this.normals[i * 3 + 1] = this.restNormals[i * 3 + 1]!;
      this.normals[i * 3 + 2] = normalZ;
    }
    this.positionAttr.needsUpdate = true;
    this.normalAttr.needsUpdate = true;
    placeSpectral(
      this.cloud,
      this.positions,
      this.normals,
      this.cloudPositions,
      this.cloudNormals,
    );
    this.cloudPositionAttr.needsUpdate = true;
    this.cloudNormalAttr.needsUpdate = true;
  }
}

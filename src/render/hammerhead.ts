import * as THREE from 'three';
import { buildHammerhead, HAMMERHEAD_MOTION } from './hammerhead-geometry';
import { hammerheadFragment, hammerheadVertex } from './hammerhead-shader';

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
      depthWrite: true,
    });
    material.forceSinglePass = true;
    const body = new THREE.Mesh(buffer, material);
    body.frustumCulled = false;
    body.name = 'hammerhead-body';
    this.root.name = 'hammerhead';
    this.root.add(body);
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
  }
}

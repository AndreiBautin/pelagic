import * as THREE from 'three';
import type { BellShape } from './jellyfish-bell-geometry';
import { buildBloomCloud } from './jellyfish-bloom-geometry';
import { bloomFragment, bloomVertex } from './jellyfish-bloom-shaders';

/** Margin beyond the rest cloud for flutter, breath and dissolve drift. */
export const BLOOM_DRIFT_MARGIN = 0.5;

/**
 * One additive point draw for the whole SPECTRAL BLOOM cloud, in the bell's
 * local space. Uniform objects are the bell's shared ones; the owner's scene
 * traversal disposes geometry and material.
 */
export function createBloomPoints(
  uniforms: Record<string, THREE.IUniform>,
  seed: number,
  shape: BellShape,
): THREE.Points {
  const cloud = buildBloomCloud(seed, shape);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(cloud.positions, 3),
  );
  geometry.setAttribute('normal', new THREE.BufferAttribute(cloud.normals, 3));
  geometry.setAttribute('aBloom', new THREE.BufferAttribute(cloud.bloom, 4));
  geometry.setDrawRange(0, cloud.count);
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += BLOOM_DRIFT_MARGIN;
  const material = new THREE.ShaderMaterial({
    vertexShader: bloomVertex,
    fragmentShader: bloomFragment,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    premultipliedAlpha: true,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'spectral-bloom';
  return points;
}

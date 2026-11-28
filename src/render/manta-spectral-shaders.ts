import { TAIL_CHUNK, WAVE_CHUNK } from './manta-shaders';

// SPECTRAL BLOOM point shaders for the manta, in the same language as
// jellyfish-bloom-shaders.ts: additive cyan/turquoise/lilac light per soft
// splat, a silhouette limb from the bent surface normal, coherent light that
// rides the wing wave, a slow drift/swell and the shared pulse response.
// Points move with exactly the skin's deformation chunks: disc and head
// layers by the height-field wing wave, the tail layer by tailOffset().
// Layer ids match CLOUD_LAYER in manta-spectral-geometry.ts.

export const cloudVertex = /* glsl */ `
  ${WAVE_CHUNK}
  ${TAIL_CHUNK}
  attribute vec4 aCloud;
  uniform float uPixelRatio;
  uniform float uViewportHeight;
  uniform float uPatch;
  varying vec3 vLight;
  void main() {
    float layer = aCloud.x;
    float seed = aCloud.w;
    float r2 = fract(seed * 7.31 + 0.17), r3 = fract(seed * 13.7 + 0.53);
    bool tail = layer > 9.5;
    vec3 p = position;
    vec3 n = normal;
    float phase;
    float reachAlong = 0.0;
    if (tail) {
      float along = clamp(aCloud.y, 0.0, 1.0);
      p += tailOffset(along);
      phase = tailPhaseX(along);
      reachAlong = along;
    } else {
      vec3 w = wingWave(position.xz);
      p.y += w.x;
      n = bendNormal(normal, w);
      phase = wavePhase(position.xz);
    }
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;

    vec3 nv = normalize(normalMatrix * n);
    float facing = clamp(abs(dot(nv, normalize(-view.xyz))), 0.0, 1.0);
    float limb = pow(1.0 - facing, 2.2);
    float s = clamp(spanOf(position.x), 0.0, 1.0);
    float shoulder = exp(-sq((s - 0.24) / 0.14));

    float peak, size;
    if (layer < 0.5) { peak = 0.16 * (0.4 + 1.0 * limb) * (1.0 + 0.3 * uPatch * shoulder); size = 0.02; }
    else if (layer < 1.5) { peak = 0.11 * (0.35 + 1.0 * limb); size = 0.018; }
    else if (layer < 2.5) { peak = 0.075 * (0.6 + 0.5 * limb); size = 0.016; }
    else if (layer < 3.5) { peak = 0.21 * (0.55 + 0.75 * limb); size = 0.02; }
    else if (layer < 4.5) { peak = 0.12; size = 0.015; }
    else if (layer < 5.5) { peak = 0.19 * (0.5 + 0.8 * limb); size = 0.016; }
    else if (layer < 6.5) { peak = 0.2; size = 0.012; }
    else if (layer < 7.5) { peak = 0.13; size = 0.013; }
    else if (layer < 8.5) { peak = 0.13; size = 0.013; }
    else if (layer < 9.5) { peak = 0.18 * (0.5 + 0.8 * limb); size = 0.014; }
    else { peak = 0.22 * (1.0 - 0.55 * reachAlong) * (0.5 + 0.7 * limb); size = 0.015 * (1.0 - 0.45 * reachAlong); }

    // Coherent light: crests ride the flap wave out to the tips; a pulse
    // front sweeps back from the head; slow drift and swell, gentle shimmer.
    float crest = 0.5 + 0.5 * sin(phase);
    float reach = length(position.xz - vec2(0.0, 1.0));
    float front = (reach - uPulseAge * 1.6) * 2.5;
    float response = exp(-front * front) * pulseEnvelope(uPulseAge);
    float drift = 0.5 + 0.5 * sin(s * 3.0 - uSwim * 0.23 + position.z * 1.5 + uSeed * 0.5);
    float swell = pow(clamp(0.5 + 0.5 * sin(s * 6.0 - uSwim * 0.5 + position.z * 2.0 + uSeed), 0.0, 1.0), 3.0);
    float shimmer = 0.86 + 0.14 * sin(uSwim * (0.35 + 0.4 * r2) + seed * TAU);
    float energy = (1.0 + 0.35 * crest + 1.4 * response + 0.35 * swell) * shimmer;

    float underside = (layer > 0.5 && layer < 1.5) || (layer > 6.5 && layer < 8.5) ? 1.0 : 0.0;
    vec3 turquoise = vec3(0.14, 0.9, 0.76), lilac = vec3(0.66, 0.5, 1.0);
    float k = tail ? 0.25 + 0.6 * reachAlong : s;
    vec3 color = mix(turquoise, uTint, smoothstep(0.05, 0.5, k));
    color = mix(color, lilac,
      clamp(smoothstep(0.55, 1.0, k) * 0.5 + 0.3 * drift - 0.1 + r3 * 0.2 + underside * 0.25, 0.0, 0.85));
    if (layer > 5.5 && layer < 6.5) color = mix(lilac, uTint, 0.3);

    // Soft world-sized splats that honour the owner's uniform scale. Splats
    // under the pixel minimum are enlarged but dimmed by area.
    size *= (0.55 + 0.9 * r2 * r2) * length(modelMatrix[0].xyz);
    float px = size * projectionMatrix[1][1] * 0.5 * uViewportHeight * uPixelRatio
      / max(0.5, -view.z);
    float minimum = 1.6 * uPixelRatio;
    gl_PointSize = clamp(px, minimum, 9.0 * uPixelRatio);
    float coverage = min(1.0, (px * px) / (minimum * minimum));
    vLight = color * peak * energy * coverage * uGlow;
  }
`;

export const cloudFragment = /* glsl */ `
  varying vec3 vLight;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    float splat = exp(-r2 * 3.2) * (1.0 - r2);
    gl_FragColor = vec4(vLight * splat, 0.0);
  }
`;

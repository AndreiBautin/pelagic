import { WING_WAVE } from './manta-geometry';

// Manta tissue shaders in the SPECTRAL BLOOM style. The skin is a quiet,
// translucent mesoglea-like layer under the luminous point cloud
// (manta-spectral-shaders.ts): premultiplied light where rgb is emitted
// light and alpha is how much of what lies behind it absorbs. Thick body
// tissue and grazing angles read denser. The deformation chunks below are
// shared verbatim by the skin and the cloud, so every point rides the exact
// mesh motion. The wing wave is mirrored on the CPU by manta-geometry.ts
// wingWave() for tests; keep both in sync.

const f = (x: number): string => (Number.isInteger(x) ? `${x}.0` : `${x}`);

/** Shared uniforms, pulse envelope and the disc's height-field wing wave. */
export const WAVE_CHUNK = /* glsl */ `
  const float TAU = 6.2831853;
  uniform float uTime;
  uniform float uGlow;
  uniform float uPulseAge;
  uniform vec3 uTint;
  uniform float uSwim;
  uniform float uSeed;
  uniform float uHalfSpan;
  float sq(float x) { return x * x; }
  float pulseEnvelope(float age) {
    return smoothstep(0.0, 0.5, age) * (1.0 - smoothstep(1.0, 2.6, age));
  }
  // Smooth span fraction: 0 on the midline, 1 at the wingtip.
  float spanOf(float x) {
    return max(0.0, (sqrt(x * x + 0.0036) - 0.06) / uHalfSpan);
  }
  float wavePhase(vec2 xz) {
    return uSwim * ${f(WING_WAVE.omega)} - spanOf(xz.x) * ${f(WING_WAVE.spanLag)}
      + xz.y * ${f(WING_WAVE.chordLag)};
  }
  // Vertical wing displacement and its (x, z) gradient: (h, dh/dx, dh/dz).
  // Zero on the midline; the wave travels outward to the tips and rearward.
  vec3 wingWave(vec2 xz) {
    float r = sqrt(xz.x * xz.x + 0.0036);
    float dax = xz.x / r;
    float s = spanOf(xz.x);
    float base = ${f(WING_WAVE.amplitude)} *
      (1.0 + ${f(WING_WAVE.pulseBoost)} * pulseEnvelope(uPulseAge));
    float amp = base * pow(s, 1.7);
    float damp = base * 1.7 * pow(s, 0.7) / uHalfSpan * dax;
    float phase = wavePhase(xz);
    float dphase = -${f(WING_WAVE.spanLag)} / uHalfSpan * dax;
    float sn = sin(phase);
    float cs = cos(phase);
    return vec3(amp * sn, damp * sn + amp * cs * dphase,
      amp * cs * ${f(WING_WAVE.chordLag)});
  }
  // Tilt a rest normal by the displacement slope (exact for a height field).
  vec3 bendNormal(vec3 n, vec3 w) {
    return normalize(n + vec3(-w.y, 0.0, -w.z) * n.y);
  }
`;

/** The whip tail's travelling offset; depends only on position along it. */
export const TAIL_CHUNK = /* glsl */ `
  float tailPhaseX(float along) { return uSwim * 1.25 - along * 4.5 + uSeed; }
  float tailPhaseY(float along) {
    return uSwim * ${f(WING_WAVE.omega)} - along * 3.0 + 1.3;
  }
  vec3 tailOffset(float along) {
    float grow = pow(along, 1.6);
    return vec3(0.15 * grow * sin(tailPhaseX(along)),
      0.05 * along * sin(tailPhaseY(along)), 0.0);
  }
`;

const skinVaryings = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocal;
  varying vec3 vSurface;
`;

/** Disc and head detail: both follow the same wing wave so nothing detaches. */
export const skinVertex = /* glsl */ `
  ${WAVE_CHUNK}
  ${skinVaryings}
  attribute vec3 aSurface;
  void main() {
    vec3 w = wingWave(position.xz);
    vec3 p = position + vec3(0.0, w.x, 0.0);
    vec3 n = bendNormal(normal, w);
    vLocal = position;
    vSurface = aSurface;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** Whip tail: a lateral wave travelling to the tip, rooted at rest. */
export const tailVertex = /* glsl */ `
  ${WAVE_CHUNK}
  ${TAIL_CHUNK}
  ${skinVaryings}
  attribute vec3 aSurface;
  uniform float uTailLength;
  void main() {
    float along = clamp(aSurface.y, 0.0, 1.0);
    float phaseX = tailPhaseX(along);
    float phaseY = tailPhaseY(along);
    float grow = pow(along, 1.6);
    vec3 p = position + tailOffset(along);
    // Tangent of the displaced centreline; keep the normal perpendicular.
    float dgrow = 1.6 * pow(along, 0.6);
    vec3 t = normalize(vec3(
      0.15 * (dgrow * sin(phaseX) - grow * 4.5 * cos(phaseX)),
      0.05 * (sin(phaseY) - along * 3.0 * cos(phaseY)) - 0.12 * along,
      uTailLength));
    vec3 n = normalize(normal - t * dot(normal, t));
    vLocal = position;
    vSurface = aSurface;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/**
 * Translucent tissue: deep teal mesoglea whose density grows with thickness
 * and grazing angle, a faint spectral fresnel and darker glossy eyes. Peaks
 * stay far below the cloud; alpha absorbs at most ~0.24.
 */
export const skinFragment = /* glsl */ `
  ${WAVE_CHUNK}
  ${skinVaryings}
  uniform float uPatch;
  void main() {
    vec3 n = normalize(vWorldNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 view = normalize(cameraPosition - vWorldPos);
    float facing = clamp(abs(dot(n, view)), 0.0, 1.0);
    float part = vSurface.x;
    float ax = abs(vLocal.x);
    float s = clamp(spanOf(vLocal.x), 0.0, 1.0);
    // Optical path: the domed body is thick, wings and appendages thin.
    float thick = part < 0.5
      ? 0.022 + 0.3 * exp(-sq(ax / 0.45) - sq((vLocal.z - 0.15) / 0.95))
      : 0.03;
    float d = 1.0 - exp(-thick / max(facing, 0.14) * 5.0);
    vec3 turquoise = vec3(0.14, 0.9, 0.76), lilac = vec3(0.66, 0.5, 1.0);
    vec3 hue = mix(turquoise, uTint, smoothstep(0.05, 0.5, s));
    hue = mix(hue, lilac, smoothstep(0.55, 1.0, s) * 0.5);
    vec3 deep = vec3(0.008, 0.04, 0.06);
    float key = clamp(dot(n, normalize(vec3(0.3, 1.0, 0.2))) * 0.5 + 0.5, 0.0, 1.0);
    float fresnel = pow(1.0 - facing, 3.0);
    // Faint light riding the same wave crest the cloud follows.
    float crest = 0.5 + 0.5 * sin(wavePhase(vLocal.xz));
    vec3 light = mix(deep, hue * 0.3, 0.3 + 0.1 * uPatch) * d * (0.1 + 0.08 * key)
      + mix(hue, lilac, 0.35) * fresnel * d * 0.05
      + hue * d * crest * 0.012;
    float absorb = d * 0.2;
    if (part > 1.5 && part < 2.5) {
      // Eye: a darker glossy lens.
      float glint = pow(clamp(dot(reflect(-view, n), normalize(vec3(0.3, 1.0, 0.2))), 0.0, 1.0), 30.0);
      light = deep * 0.5 + lilac * glint * 0.08;
      absorb = 0.45;
    }
    gl_FragColor = vec4(light * uGlow, absorb);
  }
`;

import { WING_WAVE } from './manta-geometry';

// Authored manta shaders. The skin is opaque and lit analytically (no scene
// lights, no textures): wrapped down-welling key light, faint up-welling
// from below, a camera-facing fresnel rim, a narrow wet sheen and a broad
// directional glaze. Colour stays dark petrol on the dorsal side and muted
// pale grey ventrally, so the animal has sculptural mass and stays far
// quieter than the jellyfish. The wing wave below is mirrored on the CPU by
// manta-geometry.ts wingWave() for tests; keep both in sync.

const f = (x: number): string => (Number.isInteger(x) ? `${x}.0` : `${x}`);

const common = /* glsl */ `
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
  // Vertical wing displacement and its (x, z) gradient: (h, dh/dx, dh/dz).
  // Zero on the midline; the wave travels outward to the tips and rearward.
  vec3 wingWave(vec2 xz) {
    float r = sqrt(xz.x * xz.x + 0.0036);
    float ax = r - 0.06;
    float dax = xz.x / r;
    float s = max(0.0, ax / uHalfSpan);
    float base = ${f(WING_WAVE.amplitude)} *
      (1.0 + ${f(WING_WAVE.pulseBoost)} * pulseEnvelope(uPulseAge));
    float amp = base * pow(s, 1.7);
    float damp = base * 1.7 * pow(s, 0.7) / uHalfSpan * dax;
    float phase = uSwim * ${f(WING_WAVE.omega)} - s * ${f(WING_WAVE.spanLag)}
      + xz.y * ${f(WING_WAVE.chordLag)};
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

const skinVaryings = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec3 vLocal;
  varying vec3 vSurface;
  varying float vSide;
`;

/** Disc and head detail: both follow the same wing wave so nothing detaches. */
export const skinVertex = /* glsl */ `
  ${common}
  ${skinVaryings}
  attribute vec3 aSurface;
  void main() {
    vec3 w = wingWave(position.xz);
    vec3 p = position + vec3(0.0, w.x, 0.0);
    vec3 n = bendNormal(normal, w);
    vLocal = position;
    vSurface = aSurface;
    vSide = normal.y;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/** Whip tail: a lateral wave travelling to the tip, rooted at rest. */
export const tailVertex = /* glsl */ `
  ${common}
  ${skinVaryings}
  attribute vec3 aSurface;
  uniform float uTailLength;
  void main() {
    float along = clamp(aSurface.y, 0.0, 1.0);
    float phaseX = uSwim * 1.25 - along * 4.5 + uSeed;
    float phaseY = uSwim * ${f(WING_WAVE.omega)} - along * 3.0 + 1.3;
    float grow = pow(along, 1.6);
    vec3 p = position;
    p.x += 0.15 * grow * sin(phaseX);
    p.y += 0.05 * along * sin(phaseY);
    // Tangent of the displaced centreline; keep the normal perpendicular.
    float dgrow = 1.6 * pow(along, 0.6);
    vec3 t = normalize(vec3(
      0.15 * (dgrow * sin(phaseX) - grow * 4.5 * cos(phaseX)),
      0.05 * (sin(phaseY) - along * 3.0 * cos(phaseY)) - 0.12 * along,
      uTailLength));
    vec3 n = normalize(normal - t * dot(normal, t));
    vLocal = position;
    vSurface = aSurface;
    vSide = normal.y;
    vec4 world = modelMatrix * vec4(p, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

export const skinFragment = /* glsl */ `
  ${common}
  ${skinVaryings}
  uniform float uPatch;
  void main() {
    vec3 n = normalize(vWorldNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 view = normalize(cameraPosition - vWorldPos);
    vec3 key = normalize(vec3(0.3, 1.0, 0.2));
    float part = vSurface.x;
    float ax = abs(vLocal.x);
    float dorsal = smoothstep(-0.2, 0.25, vSide);

    // Dorsal: dark petrol with slow mottling and pale shoulder chevrons.
    float mottle = 0.5 + 0.5 * sin(vLocal.x * 7.0 + uSeed) * sin(vLocal.z * 6.0 - uSeed * 0.7);
    vec3 back = vec3(0.014, 0.05, 0.058) * (0.85 + 0.3 * mottle);
    float chevron = exp(-sq((ax - 0.62) / 0.26)
      - sq((vLocal.z - 0.42 + 0.35 * (ax - 0.62)) / 0.2));
    back = mix(back, vec3(0.075, 0.12, 0.13), chevron * (0.3 + 0.35 * uPatch));
    // Ventral: muted pale grey, darker toward the disc margin.
    vec3 belly = vec3(0.17, 0.205, 0.215);
    if (part < 0.5) {
      float xi = 0.5 - 0.5 * cos(vSurface.z * TAU);
      float inner = clamp(4.0 * xi * (1.0 - xi), 0.0, 1.0);
      float span = clamp(abs(vSurface.y), 0.0, 1.0);
      float margin = 1.0 - smoothstep(0.0, 0.3, inner * (1.0 - span * span));
      belly = mix(belly, vec3(0.06, 0.085, 0.095), margin * 0.75);
      // Mouth: a wide dark slot across the underside of the head.
      float mouth = smoothstep(0.95, 0.99, vLocal.z) * (1.0 - smoothstep(1.07, 1.1, vLocal.z))
        * (1.0 - smoothstep(0.22, 0.27, ax));
      belly = mix(belly, vec3(0.02, 0.03, 0.035), mouth * 0.85);
      // Five curved gill slits each side, anti-aliased.
      float rows = (0.86 - vLocal.z) / 0.1;
      float k = floor(rows + 0.5);
      float offset = (rows - k) * 0.1 - 0.05 * sq((ax - 0.32) / 0.12);
      float aa = fwidth(offset) + 1e-4;
      float slit = 1.0 - smoothstep(0.005, 0.005 + aa * 1.5, abs(offset));
      float zone = smoothstep(0.18, 0.22, ax) * (1.0 - smoothstep(0.42, 0.46, ax))
        * step(-0.5, rows) * step(rows, 4.5);
      belly *= 1.0 - 0.55 * slit * zone;
    }
    vec3 base = mix(belly, back, dorsal);

    float ndl = dot(n, key);
    float wrap = clamp(ndl * 0.55 + 0.45, 0.0, 1.0);
    wrap *= wrap;
    float upwell = clamp(-n.y, 0.0, 1.0);
    float ndv = clamp(dot(n, view), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.0);
    float spec = pow(clamp(dot(n, normalize(key + view)), 0.0, 1.0), 40.0);
    float glaze = pow(clamp(dot(reflect(-view, n), key), 0.0, 1.0), 5.0);

    vec3 color = base * (0.32 + 1.05 * wrap + 0.25 * upwell);
    vec3 rim = mix(vec3(0.16, 0.62, 0.66), uTint, 0.35);
    color += rim * fresnel * (0.12 + 0.1 * wrap) * (0.7 + 0.3 * uGlow);
    color += vec3(0.5, 0.72, 0.78) * (spec * 0.16 + glaze * 0.035) * mix(0.6, 1.0, dorsal);

    if (part > 1.5 && part < 2.5) {
      // Eye: a dark glossy lens with a small cool glint.
      color = vec3(0.006, 0.014, 0.016) + rim * fresnel * 0.08
        + vec3(0.6, 0.8, 0.85) * spec * 0.6;
    }
    // Understated response: a faint cool glow sweeping back from the head.
    float reach = length(vLocal.xz - vec2(0.0, 1.0));
    float wave = exp(-sq((reach - uPulseAge * 1.4) * 2.5)) * pulseEnvelope(uPulseAge);
    color += rim * wave * 0.05 * dorsal * uGlow;
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Restrained dorsal specks riding the same wave, additive and sparse. */
export const sparkleVertex = /* glsl */ `
  ${common}
  attribute vec3 aSeed;
  uniform float uPixelRatio;
  uniform float uViewportHeight;
  varying vec3 vLight;
  void main() {
    vec3 w = wingWave(position.xz);
    vec3 p = position + vec3(0.0, w.x, 0.0);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    vec3 n = normalize(normalMatrix * bendNormal(normal, w));
    float facing = clamp(abs(dot(n, normalize(-view.xyz))), 0.0, 1.0);
    float glance = pow(1.0 - facing, 2.0);
    float seed = aSeed.z;
    float drift = 0.5 + 0.5 * sin(uSwim * 0.6 - aSeed.x * 4.0 - aSeed.y * 2.0 + seed * 1.5);
    float front = exp(-sq((aSeed.x - uPulseAge * 0.5) * 5.0)) * pulseEnvelope(uPulseAge);
    float scale = length(modelMatrix[0].xyz);
    float size = 0.012 * scale * (0.6 + 0.8 * fract(seed * 7.31));
    float px = size * projectionMatrix[1][1] * 0.5 * uViewportHeight * uPixelRatio
      / max(0.5, -view.z);
    float minimum = 1.4 * uPixelRatio;
    gl_PointSize = clamp(px, minimum, 6.0 * uPixelRatio);
    float coverage = min(1.0, (px * px) / (minimum * minimum));
    vec3 color = mix(vec3(0.2, 0.75, 0.72), uTint, 0.4);
    vLight = color * (0.03 + 0.05 * drift + 0.25 * front) * (0.5 + glance) * coverage * uGlow;
  }
`;

export const sparkleFragment = /* glsl */ `
  varying vec3 vLight;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    float splat = exp(-r2 * 3.2) * (1.0 - r2);
    gl_FragColor = vec4(vLight * splat, 0.0);
  }
`;

// Authored tissue shaders for the hero bell, deliberately restrained under
// the SPECTRAL BLOOM point cloud (jellyfish-bloom-shaders.ts), which now
// carries the form. Every material writes premultiplied
// light: rgb is emitted light, alpha is how much of what lies behind the
// tissue it absorbs. Peaks stay well under 1 so the root's tone mapping and
// bloom decide the final glow; nothing here is a white neon line.

const common = /* glsl */ `
  const float TAU = 6.2831853;
  uniform float uTime;
  uniform float uGlow;
  uniform float uPulseAge;
  uniform vec3 uTint;
  uniform float uSeed;
  // Matches simulation/math.ts contraction().
  float squeeze() { return pow((sin(uTime * 2.15) + 1.0) * 0.5, 3.0); }
  // Light from a response, travelling from the crown to the margin.
  float response(float k) {
    float d = (k - uPulseAge * 1.3) * 7.0;
    return exp(-d * d) *
      step(0.0, uPulseAge) * step(uPulseAge, 1.4);
  }
  // A beat of light that rides outward with every contraction.
  float beat(float k) {
    float front = fract(uTime * 2.15 / TAU + 0.2) * 1.25 - 0.1;
    float d = (k - front) * 8.0;
    return exp(-d * d);
  }
  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453);
  }
  // Mesoglea: emission and absorption grow with the optical path, which is
  // long at grazing angles and through the thick crown.
  float density(float thickness, float facing, float k) {
    return 1.0 - exp(-thickness / max(facing, 0.14) * k);
  }
`;

/** Bell layers: subtle travelling breath that is zero at crown and rim. */
export const bellVertex = /* glsl */ `
  attribute vec2 aBell;
  uniform float uTime;
  varying vec2 vBell;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vBell = aBell;
    vec3 p = position;
    float k = clamp(aBell.y / 0.98, 0.0, 1.0);
    p.xz *= 1.0 + 0.012 * sin(k * 3.14159265) * sin(k * 5.0 - uTime * 2.15);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

/** Lens of the bell: thick, softly lit mesoglea with sparse nematocyst warts. */
export const exumbrellaFragment = /* glsl */ `
  ${common}
  varying vec2 vBell;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vView);
    float facing = abs(dot(n, v));
    float t = vBell.y, a = vBell.x * TAU;
    float k = clamp(t / 0.98, 0.0, 1.0);
    float thickness = mix(0.11, 0.022, pow(k, 1.3));
    float d = density(thickness, facing, 7.0);
    // Light from the surface above: wrapped diffuse and forward scatter.
    vec3 sun = normalize((viewMatrix * vec4(0.25, 1.0, 0.15, 0.0)).xyz);
    float wrap = pow(clamp(dot(n, sun) * 0.5 + 0.5, 0.0, 1.0), 2.0);
    float forward = pow(clamp(dot(-v, sun), 0.0, 1.0), 5.0);
    vec3 deep = vec3(0.015, 0.075, 0.12);
    vec3 body = mix(deep, uTint * 0.55, 0.25 + 0.45 * k);
    // Soft meridian grooves between the eight lobes catch a little light.
    float groove = pow(0.5 + 0.5 * cos(8.0 * a + 0.35 * sin(3.0 * a) + 3.14159), 24.0)
      * sin(3.14159 * k);
    // Nematocyst warts: one jittered cell per patch, whole rings per row so
    // the pattern is seamless; fades before it would alias.
    float row = floor(t * 34.0);
    float ring = max(sin(1.77 * (row + 0.5) / 34.0), 0.06);
    float columns = max(6.0, floor(ring * 160.0));
    vec2 cell = vec2(vBell.x * columns, t * 34.0);
    vec2 id = vec2(floor(cell.x), row), f = fract(cell) - 0.5;
    vec2 jitter = vec2(hash21(id), hash21(id + 17.3)) - 0.5;
    float present = step(0.58, hash21(id + 3.1));
    float aa = clamp(1.0 - fwidth(cell.y) * 2.5, 0.0, 1.0);
    float wart = present * (1.0 - smoothstep(0.06, 0.22, length(f - jitter * 0.55)))
      * smoothstep(0.15, 0.7, k) * aa;
    float breath = 0.9 + 0.22 * squeeze();
    vec3 light = body * d * (0.14 + 0.12 * wrap) * breath
      + uTint * d * forward * 0.22
      + uTint * groove * d * 0.05
      + mix(uTint, vec3(0.66, 0.5, 1.0), 0.35) * wart * 0.025
      + uTint * d * (response(k) * 0.35 + beat(k) * 0.03);
    gl_FragColor = vec4(light * uGlow * 0.8, d * 0.15);
  }
`;

/**
 * Inner lining: a branching radial canal tree (8 primaries, three
 * bifurcations to 64 branches at the ring canal) carrying travelling
 * cyan/violet bioluminescence, coronal muscle and the gastric rosette.
 */
export const subumbrellaFragment = /* glsl */ `
  ${common}
  varying vec2 vBell;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vView);
    float facing = abs(dot(n, v));
    float t = vBell.y, a = vBell.x * TAU;
    float k = clamp(t / 0.98, 0.0, 1.0);
    float radius = max(sin(1.77 * t), 0.02);

    // Organic meander as a periodic domain warp, so the tree stays joined.
    float x = a + (0.028 * sin(t * 13.0 + a * 3.0) + 0.018 * sin(t * 21.0 - a * 5.0))
      * smoothstep(0.1, 0.4, t);
    float w = TAU / 8.0;
    x = mod(x + w * 0.5, TAU);
    float primary = floor(x / w);
    float center = (primary + 0.5) * w;
    float s1 = smoothstep(0.40, 0.52, t);
    float s2 = smoothstep(0.60, 0.69, t);
    float s3 = smoothstep(0.78, 0.86, t);
    float side = x < center ? -1.0 : 1.0;
    float c1 = center + side * w * 0.25;
    center += side * w * 0.25 * s1;
    side = x < c1 ? -1.0 : 1.0;
    float c2 = c1 + side * w * 0.125;
    center += side * w * 0.125 * s2;
    side = x < c2 ? -1.0 : 1.0;
    center += side * w * 0.0625 * s3;
    float level = s1 + s2 + s3;
    float dist = abs(x - center) * radius;
    float width = 0.013 * mix(1.0, 0.42, level / 3.0);
    float aa = fwidth(dist) * 1.2 + 1e-4;
    float reach = smoothstep(0.08, 0.15, t) * (1.0 - smoothstep(0.972, 0.985, t));
    float line = (1.0 - smoothstep(width - aa, width + aa, dist)) * reach;
    float halo = exp(-dist / (width * 3.2)) * reach;

    // Ring canal and the soft gastric cross around the centre.
    float ringDist = abs(t - 0.968) * 1.77;
    float ringAa = fwidth(ringDist) * 1.2 + 1e-4;
    float ringLine = 1.0 - smoothstep(0.007 - ringAa, 0.007 + ringAa, ringDist);
    float ringHalo = exp(-ringDist / 0.025);
    float gastric = exp(-pow(t / 0.14, 2.0)) * (0.55 + 0.45 * cos(4.0 * (a - 0.7854)));

    // Travelling light: a fast cyan trickle and a slow violet swell along
    // each primary's whole subtree, plus the contraction beat.
    float flow = pow(0.5 + 0.5 * sin(t * 17.0 - uTime * 1.6 + primary * 1.3), 8.0);
    float swell = pow(0.5 + 0.5 * sin(t * 6.0 - uTime * 0.55 + primary * 2.1), 3.0);
    vec3 violet = vec3(0.56, 0.26, 1.0);
    vec3 canalColor = mix(uTint, violet, clamp(smoothstep(0.3, 0.95, t) * 0.55 + 0.35 * swell, 0.0, 1.0));
    float energy = 0.2 + 0.75 * flow + 0.6 * beat(k) + 1.6 * response(k);

    float muscle = pow(0.5 + 0.5 * sin(t * 260.0), 6.0) * smoothstep(0.55, 0.9, t)
      * clamp(1.0 - fwidth(t * 260.0) * 0.4, 0.0, 1.0);
    float d = density(0.02, facing, 12.0);

    vec3 light = canalColor * (line * energy * 0.14 + halo * energy * 0.035)
      + mix(uTint, violet, 0.3) * (ringLine * 0.08 + ringHalo * 0.03) * (0.7 + 0.6 * beat(1.0) + response(1.0))
      + mix(violet, uTint, 0.4) * gastric * 0.05 * (0.85 + 0.3 * swell)
      + uTint * (muscle * 0.02 + d * 0.025);
    gl_FragColor = vec4(light * uGlow, d * 0.06 + line * 0.015);
  }
`;

/** Skirt: flutters with the beat. Lappets and notches are cut in the shader. */
export const skirtVertex = /* glsl */ `
  attribute vec2 aBell;
  uniform float uTime;
  varying vec2 vBell;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vBell = aBell;
    float a = aBell.x * 6.2831853, s = aBell.y;
    vec3 p = position + normal * 0.02 * pow(s, 1.5)
      * sin(uTime * 2.15 - s * 4.0 + a * 8.0);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;
export const skirtFragment = /* glsl */ `
  ${common}
  varying vec2 vBell;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float s = vBell.y, a = vBell.x * TAU;
    float scallop = 0.7 + 0.3 * pow(0.5 + 0.5 * cos(16.0 * a), 0.7);
    float notch = pow(0.5 + 0.5 * cos(8.0 * a), 60.0);
    float edge = scallop - 0.45 * notch;
    float aa = fwidth(s) * 1.5 + 1e-4;
    float inside = 1.0 - smoothstep(edge - aa, edge + aa, s);
    if (inside < 0.002) discard;
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    float facing = abs(dot(n, normalize(vView)));
    float d = density(0.012, facing, 9.0);
    float flute = pow(0.5 + 0.5 * cos(64.0 * a), 10.0) * clamp(1.0 - fwidth(a * 64.0) * 0.5, 0.0, 1.0);
    float lipDistance = (edge - s) / 0.045;
    float lip = exp(-lipDistance * lipDistance);
    vec3 violet = vec3(0.56, 0.26, 1.0);
    vec3 color = mix(uTint, violet, 0.3 + 0.25 * sin(a * 3.0 + uTime * 0.2));
    float energy = 1.0 + beat(1.0) * 0.8 + response(1.0) * 1.5;
    vec3 light = color * (d * 0.07 + flute * d * 0.035 + lip * 0.06 * energy);
    gl_FragColor = vec4(light * inside * uGlow, d * 0.12 * inside);
  }
`;

/** Gonads, manubrium and sense organs: volumetric tubes that glow from within. */
export const organVertex = /* glsl */ `
  attribute float aPart;
  attribute float aAlong;
  attribute float aAround;
  varying float vPart;
  varying float vAlong;
  varying float vAround;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vPart = aPart; vAlong = aAlong; vAround = aAround;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;
export const organFragment = /* glsl */ `
  ${common}
  varying float vPart;
  varying float vAlong;
  varying float vAround;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    float facing = abs(dot(n, normalize(vView)));
    float core = pow(facing, 0.8);
    float edge = pow(max(1.0 - facing, 0.0), 2.2);
    vec3 light;
    float absorb;
    if (vPart < 0.5) {
      // Gonad: pleated violet-rose tissue lit from inside.
      vec3 rose = vec3(0.95, 0.42, 0.85), violet = vec3(0.6, 0.28, 0.98);
      vec3 color = mix(mix(violet, rose, 0.3 + 0.3 * sin(vAlong * 9.0)), uTint, 0.18);
      float pleat = pow(0.5 + 0.5 * sin(vAlong * 140.0 + vAround * 2.0), 3.0);
      vec2 g = vec2(vAlong * 210.0, vAround * 3.0);
      float grain = step(0.72, hash21(floor(g))) * (1.0 - smoothstep(0.1, 0.45, length(fract(g) - 0.5)))
        * clamp(1.0 - fwidth(g.x) * 2.0, 0.0, 1.0);
      float swell = 0.85 + 0.3 * pow(0.5 + 0.5 * sin(uTime * 0.55 - vAlong * 3.0), 2.0);
      light = color * (0.05 + 0.2 * core + 0.16 * pleat * core + 0.1 * edge + 0.12 * grain) * swell
        + color * response(0.2) * 0.5;
      absorb = 0.18 * core;
    } else if (vPart < 1.5) {
      // Manubrium: milky, faintly cyan, brightest along its four frilled corners.
      float corner = pow(abs(cos(2.0 * vAround)), 12.0) * smoothstep(0.2, 1.0, vAlong);
      vec3 color = mix(uTint, vec3(0.72, 0.9, 1.0), 0.45);
      light = color * (0.02 + 0.07 * core + 0.1 * edge + 0.14 * corner)
        * (0.9 + 0.25 * squeeze()) + color * response(0.15) * 0.25;
      absorb = 0.1 * core;
    } else {
      // Rhopalia: tiny pale lilac lanterns in the marginal notches.
      vec3 color = vec3(0.78, 0.7, 0.95);
      light = color * (0.06 + 0.08 * core) * (0.8 + 0.2 * sin(uTime * 1.3 + vAlong * 40.0));
      absorb = 0.3;
    }
    // Subordinate to the particle cloud: a dim, mostly transparent glimpse.
    gl_FragColor = vec4(light * uGlow * 0.4, absorb * 0.45);
  }
`;

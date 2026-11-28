// SPECTRAL BLOOM point shaders. Additive light only: each splat adds a small
// amount of cyan, turquoise or lilac, so dense regions (the margin, the
// silhouette limb) read brighter without any opaque wash. All motion comes
// from the shared uTime and uPulseAge uniforms; nothing changes per frame
// on the CPU. Layer ids match BLOOM_LAYER in jellyfish-bloom-geometry.ts.

export const bloomVertex = /* glsl */ `
  const float TAU = 6.2831853;
  attribute vec4 aBloom;
  uniform float uTime;
  uniform float uGlow;
  uniform float uPulseAge;
  uniform float uPixelRatio;
  uniform float uViewportHeight;
  uniform vec3 uTint;
  uniform float uSeed;
  varying vec3 vLight;

  float response(float k) {
    float d = (k - uPulseAge * 1.3) * 7.0;
    return exp(-d * d) *
      step(0.0, uPulseAge) * step(uPulseAge, 1.4);
  }
  float beat(float k) {
    float front = fract(uTime * 2.15 / TAU + 0.2) * 1.25 - 0.1;
    float d = (k - front) * 8.0;
    return exp(-d * d);
  }

  void main() {
    float a = aBloom.x * TAU, c = aBloom.y, layer = aBloom.z, r = aBloom.w;
    float r2 = fract(r * 7.31 + 0.17), r3 = fract(r * 13.7 + 0.53);
    bool skirt = layer > 3.5 && layer < 5.5;
    bool dissolve = layer > 4.5 && layer < 5.5;
    vec3 p = position;
    float k;
    if (skirt) {
      // Same flutter as the skirt mesh, so specks ride the lappets.
      k = 1.0 + c * 0.3;
      p += normal * 0.02 * pow(c, 1.5) * sin(uTime * 2.15 - c * 4.0 + a * 8.0);
    } else {
      k = layer > 5.5
        ? asin(min(0.95, length(p.xz))) / (1.77 * 0.98)
        : clamp(c / 0.98, 0.0, 1.0);
      // Same breath as the bell meshes.
      p.xz *= 1.0 + 0.012 * sin(k * 3.14159265) * sin(k * 5.0 - uTime * 2.15);
    }
    float envelope = 1.0;
    if (dissolve) {
      // Slow release from the margin: drift outward/down, then fade.
      float life = fract(uTime * (0.035 + 0.03 * r2) + r);
      vec3 swirl = vec3(-sin(a), 0.0, cos(a)) * 0.03 * sin(life * 3.0 + r3 * TAU);
      p += normal * life * (0.16 + 0.3 * r3) + swirl * life;
      envelope = smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.45, 1.0, life));
      k += life * 0.4;
    }
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;

    // Silhouette limb from the surface normal: the bell reads as a strong
    // luminous outline with a dimmer, deeper centre.
    vec3 n = normalize(normalMatrix * normal);
    float facing = abs(dot(n, normalize(-view.xyz)));
    float limb = pow(clamp(1.0 - facing, 0.0, 1.0), 2.4);

    float peak, size;
    if (layer < 0.5) { peak = 0.3 * (0.3 + 1.2 * limb); size = 0.016; }
    else if (layer < 1.5) { peak = 0.17 * (0.55 + 0.6 * limb); size = 0.013; }
    else if (layer < 2.5) { peak = 0.15; size = 0.0115; }
    else if (layer < 3.5) { peak = 0.4 * (0.55 + 0.9 * limb); size = 0.0175; }
    else if (layer < 4.5) { peak = 0.26 * (1.0 - 0.6 * c); size = 0.013; }
    else if (layer < 5.5) { peak = 0.24; size = 0.01; }
    else { peak = 0.18; size = 0.0145; }

    // Coherent travelling light: contraction beat, response, slow spiral swell.
    float swell = pow(0.5 + 0.5 * sin(k * 7.0 - uTime * 0.6 + 2.0 * a + uSeed), 3.0);
    float drift = 0.5 + 0.5 * sin(k * 3.0 - uTime * 0.23 + a + uSeed * 0.5);
    float shimmer = 0.86 + 0.14 * sin(uTime * (0.35 + 0.4 * r2) + r * TAU);
    float energy = (1.0 + 0.3 * beat(k) + 1.5 * response(k) + 0.45 * swell) * shimmer;

    vec3 turquoise = vec3(0.14, 0.9, 0.76), lilac = vec3(0.66, 0.5, 1.0);
    vec3 color = mix(turquoise, uTint, smoothstep(0.08, 0.62, k));
    color = mix(color, lilac,
      clamp(smoothstep(0.72, 1.15, k) * 0.55 + 0.3 * drift - 0.1 + r3 * 0.22, 0.0, 0.85));
    if (layer > 5.5) color = mix(lilac, uTint, 0.25);

    // Soft world-sized splats, a few larger motes. Sub-minimum splats are
    // enlarged but dimmed by area so distance never adds brightness.
    size *= 0.55 + 0.9 * r2 * r2;
    float px = size * projectionMatrix[1][1] * 0.5 * uViewportHeight * uPixelRatio / max(0.5, -view.z);
    float minimum = 1.6 * uPixelRatio;
    gl_PointSize = clamp(px, minimum, 9.0 * uPixelRatio);
    float coverage = min(1.0, (px * px) / (minimum * minimum));
    vLight = color * peak * energy * envelope * coverage * uGlow;
  }
`;

export const bloomFragment = /* glsl */ `
  varying vec3 vLight;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    float splat = exp(-r2 * 3.2) * (1.0 - r2);
    gl_FragColor = vec4(vLight * splat, 0.0);
  }
`;

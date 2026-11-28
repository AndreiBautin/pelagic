/** Translucent light along the hero's simulated chains. Not the bell shaders. */
export const filamentLaceVertex = /* glsl */ `
  attribute float along;
  attribute float strand;
  attribute float lane;
  attribute float kind;
  attribute float shade;
  varying float vAlong;
  varying float vStrand;
  varying float vLane;
  varying float vKind;
  varying float vShade;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vAlong = along;
    vStrand = strand;
    vLane = lane;
    vKind = kind;
    vShade = shade;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vView = -viewPosition.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewPosition;
  }
`;

export const filamentLaceFragment = /* glsl */ `
  uniform float uTime;
  uniform float uGlow;
  uniform float uPulseAge;
  uniform vec3 uTint;
  varying float vAlong;
  varying float vStrand;
  varying float vLane;
  varying float vKind;
  varying float vShade;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    float fresnel = pow(max(1.0 - facing, 0.0), 1.45);
    float travelDistance = (vAlong - (uPulseAge - 0.22) * 0.58) * 9.0;
    float travel = exp(-travelDistance * travelDistance);
    travel *= step(0.12, uPulseAge) * step(uPulseAge, 2.7);
    vec3 rose = vec3(0.62, 0.28, 0.5);
    vec3 violet = vec3(0.34, 0.22, 0.78);
    float irid = fresnel * (0.35 + 0.4 * sin(vAlong * 2.2 + vLane + uTime * 0.18 + vShade * 5.0));
    vec3 color = mix(uTint, violet, 0.22 + 0.2 * vShade);
    color = mix(color, rose, clamp(irid, 0.0, 1.0) * 0.28);
    // Threads stay hair-fine. Ribbons are the diffuse body of each oral arm.
    float thread = 0.012 + fresnel * 0.14;
    float ribbon = 0.018 + fresnel * 0.28;
    float sheer = 0.008 + fresnel * 0.12;
    float body = thread;
    if (vKind > 1.5) body = ribbon;
    if (vKind > 2.5) body = sheer;
    float veinDistance = vLane * 1.6;
    float vein = exp(-veinDistance * veinDistance);
    float membrane = mix(0.72, 0.35 + 0.65 * fresnel, vein);
    float tip = (1.0 - smoothstep(0.9, 1.0, vAlong)) * smoothstep(0.0, 0.03, vAlong);
    float alpha = membrane * tip * mix(0.05, 0.14, fresnel);
    if (vKind < 0.5) alpha *= 0.45;
    if (vKind > 2.5) alpha *= 0.55;
    float light = (body + travel * 0.85) * uGlow * membrane * tip;
    // premultipliedAlpha blends One, OneMinusSrcAlpha. rgb is emitted light
    // and alpha is absorption. Do not multiply rgb by alpha: that second
    // compensation collapses the glow before bloom. Keep peaks under 1.
    gl_FragColor = vec4(clamp(color * light, 0.0, 0.9), clamp(alpha, 0.0, 0.28));
  }
`;

/** Soft motes sampled on the physical chains. One draw, no second motion loop. */
export const filamentSpectralVertex = /* glsl */ `
  attribute float along;
  attribute float shade;
  attribute float oral;
  attribute float size;
  attribute float gain;
  uniform float uPixelRatio;
  uniform float uPulseAge;
  varying float vShade;
  varying float vOral;
  varying float vGain;
  varying float vTravel;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    float travelDistance = (along - (uPulseAge - 0.22) * 0.58) * 9.0;
    float travel = exp(-travelDistance * travelDistance);
    travel *= step(0.12, uPulseAge) * step(uPulseAge, 2.7);
    vTravel = travel;
    vShade = shade;
    vOral = oral;
    float depth = max(1.0, -viewPosition.z);
    float px = size * uPixelRatio * 24.0 / depth;
    float minimum = max(1.2, 1.4 * uPixelRatio);
    gl_PointSize = clamp(px, minimum, 5.0);
    vGain = gain * min(1.0, px * px / (minimum * minimum));
  }
`;

export const filamentSpectralFragment = /* glsl */ `
  uniform float uGlow;
  uniform vec3 uTint;
  varying float vShade;
  varying float vOral;
  varying float vGain;
  varying float vTravel;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    if (radius > 1.0 || vGain < 0.001) discard;
    float body = exp(-radius * radius * 2.0) * (1.0 - radius * radius);
    vec3 violet = vec3(0.4, 0.26, 0.82);
    vec3 color = mix(uTint, violet, 0.18 + 0.22 * vShade);
    color = mix(color, vec3(0.5, 0.3, 0.58), vOral * 0.22);
    float emission = body * (0.4 + 0.04 * vOral + vTravel * 0.5) * uGlow * vGain;
    float alpha = body * (0.035 + 0.04 * vOral) * vGain;
    // Same premultiplied contract as the ribbons: rgb is light, alpha absorbs.
    gl_FragColor = vec4(clamp(color * emission, 0.0, 0.85), clamp(alpha, 0.0, 0.2));
  }
`;

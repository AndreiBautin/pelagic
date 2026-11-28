/** Translucent lace for the hero's simulated tentacles. Not the bell shaders. */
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
    float fresnel = pow(max(1.0 - facing, 0.0), 1.65);
    float travel = exp(-pow((vAlong - (uPulseAge - 0.22) * 0.58) * 9.0, 2.0));
    travel *= step(0.12, uPulseAge) * step(uPulseAge, 2.7);
    float nodule = pow(0.5 + 0.5 * sin(vAlong * 11.0 + vStrand * 0.7), 2.4);
    vec3 rose = vec3(0.78, 0.34, 0.58);
    vec3 violet = vec3(0.40, 0.24, 0.88);
    float irid = fresnel * (0.45 + 0.55 * sin(vAlong * 4.0 + vLane * 2.4 + uTime * 0.25 + vShade * 6.0));
    vec3 color = mix(uTint, violet, 0.18 + 0.22 * vShade);
    color = mix(color, rose, clamp(irid, 0.0, 1.0) * 0.42);
    float thread = 0.05 + fresnel * 0.34 + nodule * 0.035;
    float veil = 0.015 + fresnel * 0.14;
    float lace = 0.02 + fresnel * 0.4 + abs(vLane) * 0.05;
    float sheer = 0.012 + fresnel * 0.22;
    float frill = 0.018 + fresnel * 0.48;
    float body = thread;
    if (vKind > 0.5) body = veil;
    if (vKind > 1.5) body = lace;
    if (vKind > 2.5) body = sheer;
    if (vKind > 3.5) body = frill;
    float vein = exp(-pow(vLane * 2.4, 2.0));
    float membrane = mix(1.0, 0.45 + 0.55 * fresnel, vein);
    float tip = (1.0 - smoothstep(0.86, 1.0, vAlong)) * smoothstep(0.0, 0.025, vAlong);
    float alpha = membrane * tip * mix(0.2, 0.34, fresnel);
    if (vKind > 0.5 && vKind < 1.5) alpha *= 0.45;
    if (vKind > 2.5 && vKind < 3.5) alpha *= 0.55;
    // Premultiplied emission preserves luminous folds while alpha controls
    // absorption; tip and membrane still bound the emitted light itself.
    gl_FragColor = vec4(color * (body + travel * 1.15) * uGlow * membrane * tip, clamp(alpha, 0.0, 0.48));
  }
`;

export const filamentPearlVertex = /* glsl */ `
  attribute float along;
  attribute float shade;
  attribute float oral;
  uniform float uPixelRatio;
  uniform float uPulseAge;
  varying float vAlong;
  varying float vShade;
  varying float vOral;
  varying float vTravel;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;
    float travel = exp(-pow((along - (uPulseAge - 0.22) * 0.58) * 9.0, 2.0));
    travel *= step(0.12, uPulseAge) * step(uPulseAge, 2.7);
    vTravel = travel;
    vAlong = along;
    vShade = shade;
    vOral = oral;
    float size = mix(0.55, 0.95, oral) * (0.45 + shade * 0.55);
    gl_PointSize = clamp(size * uPixelRatio * 16.0 / max(1.0, -viewPosition.z), 1.0, 3.4);
  }
`;

export const filamentPearlFragment = /* glsl */ `
  uniform float uGlow;
  uniform vec3 uTint;
  varying float vShade;
  varying float vOral;
  varying float vTravel;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    if (radius > 1.0) discard;
    float bead = exp(-radius * radius * 3.2);
    vec3 rose = vec3(0.75, 0.36, 0.6);
    vec3 color = mix(uTint, rose, 0.25 + 0.35 * vShade);
    float light = (0.18 + 0.22 * vOral + vTravel * 0.85) * bead;
    gl_FragColor = vec4(color * light * uGlow, clamp(bead * 0.55, 0.0, 0.7));
  }
`;

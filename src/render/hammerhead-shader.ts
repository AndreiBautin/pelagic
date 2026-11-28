/** Analytic light for the hammerhead. The scene has no external lights. */
export const hammerheadVertex = /* glsl */ `
  attribute float aFlex;
  attribute float aPart;
  attribute float aBindZ;
  attribute float aBindY;
  varying float vFlex;
  varying float vPart;
  varying float vBindZ;
  varying float vBindY;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vView = -viewPosition.xyz;
    vNormal = normalize(normalMatrix * normal);
    vFlex = aFlex;
    vPart = aPart;
    vBindZ = aBindZ;
    vBindY = aBindY;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

export const hammerheadFragment = /* glsl */ `
  uniform float uTime;
  uniform float uPulseAge;
  uniform float uGlow;
  uniform vec3 uTint;
  uniform float uPixelRatio;
  uniform float uViewportHeight;
  varying float vFlex;
  varying float vPart;
  varying float vBindZ;
  varying float vBindY;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDirection = normalize(vView);
    vec3 lightDirection = normalize(vec3(0.32, 0.86, 0.42));
    float wrap = clamp(dot(normal, lightDirection) * 0.55 + 0.45, 0.0, 1.0);
    float facing = clamp(dot(normal, viewDirection), 0.0, 1.0);
    float rimPower = mix(2.4, 3.6, clamp(uViewportHeight / 1400.0, 0.0, 1.0));
    float fresnel = pow(max(1.0 - facing, 0.0), rimPower);
    float specular = pow(max(dot(reflect(-lightDirection, normal), viewDirection), 0.0), 22.0);
    vec3 slate = vec3(0.045, 0.07, 0.095);
    vec3 steel = vec3(0.16, 0.24, 0.3);
    vec3 belly = vec3(0.55, 0.58, 0.6);
    float dorsal = smoothstep(-0.05, 0.72, normal.y * 0.65 + vBindY * 1.4);
    vec3 hide = mix(belly, mix(steel, slate, dorsal), smoothstep(-0.22, 0.18, vBindY));
    hide = mix(hide, uTint, 0.07);
    float slit = 0.0;
    slit += exp(-pow((vBindZ - 0.24) * 34.0, 2.0));
    slit += exp(-pow((vBindZ - 0.16) * 34.0, 2.0));
    slit += exp(-pow((vBindZ - 0.08) * 34.0, 2.0));
    slit += exp(-pow((vBindZ - 0.0) * 34.0, 2.0));
    slit += exp(-pow((vBindZ + 0.08) * 34.0, 2.0));
    slit *= exp(-pow(vBindY * 9.0, 2.0));
    slit *= smoothstep(0.16, 0.34, abs(normal.x));
    hide *= 1.0 - 0.62 * clamp(slit, 0.0, 1.0);
    if (vPart > 0.5 && vPart < 1.5) hide = vec3(0.015, 0.02, 0.028);
    float grain = 0.5 + 0.5 * sin(vBindZ * 46.0 + vBindY * 30.0 + uTime * 0.15);
    vec3 sheen = vec3(0.62, 0.78, 0.84) * specular * (0.22 + 0.08 * grain);
    float pulse = exp(-pow((vFlex - uPulseAge * 0.55) * 7.0, 2.0));
    pulse *= step(0.05, uPulseAge) * step(uPulseAge, 2.2);
    vec3 rim = vec3(0.28, 0.72, 0.8) * fresnel * (0.16 + 0.04 * uPixelRatio);
    vec3 color = hide * (0.22 + 0.78 * wrap) + sheen + rim * uGlow;
    color += vec3(0.2, 0.55, 0.62) * pulse * 0.07 * uGlow;
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

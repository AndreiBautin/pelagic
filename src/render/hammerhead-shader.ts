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
  varying float vFlank;
  varying float vLocalUp;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vView = cameraPosition - worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vFlank = abs(normal.x);
    vLocalUp = normal.y;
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
  varying float vFlank;
  varying float vLocalUp;
  float square(float x) { return x * x; }
  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDirection = normalize(vView);
    vec3 lightDirection = normalize(vec3(0.3, 1.0, 0.2));
    float wrap = clamp(dot(normal, lightDirection) * 0.55 + 0.45, 0.0, 1.0);
    float facing = clamp(dot(normal, viewDirection), 0.0, 1.0);
    float rimPower = mix(2.4, 3.6, clamp(uViewportHeight / 1400.0, 0.0, 1.0));
    float fresnel = pow(max(1.0 - facing, 0.0), rimPower);
    float specular = pow(max(dot(reflect(-lightDirection, normal), viewDirection), 0.0), 22.0);
    vec3 deep = vec3(0.02, 0.07, 0.09);
    vec3 turquoise = vec3(0.08, 0.28, 0.3);
    vec3 belly = vec3(0.12, 0.22, 0.28);
    float dorsal = smoothstep(-0.05, 0.72, vLocalUp * 0.65 + vBindY * 1.4);
    vec3 hide = mix(belly, mix(turquoise, deep, dorsal), smoothstep(-0.22, 0.18, vBindY));
    hide = mix(hide, uTint, 0.22);
    float slit = 0.0;
    slit += exp(-square((vBindZ - 0.24) * 34.0));
    slit += exp(-square((vBindZ - 0.16) * 34.0));
    slit += exp(-square((vBindZ - 0.08) * 34.0));
    slit += exp(-square((vBindZ - 0.0) * 34.0));
    slit += exp(-square((vBindZ + 0.08) * 34.0));
    slit *= exp(-square(vBindY * 9.0));
    slit *= smoothstep(0.16, 0.34, vFlank);
    hide *= 1.0 - 0.62 * clamp(slit, 0.0, 1.0);
    if (vPart > 0.5 && vPart < 1.5) hide = vec3(0.03, 0.05, 0.08);
    float grain = 0.5 + 0.5 * sin(vBindZ * 18.0 + vBindY * 12.0 + uTime * 0.15);
    vec3 sheen = vec3(0.25, 0.55, 0.6) * specular * (0.04 + 0.02 * grain);
    float pulse = exp(-square((vFlex - uPulseAge * 0.55) * 7.0));
    pulse *= step(0.05, uPulseAge) * step(uPulseAge, 2.2);
    vec3 rim = vec3(0.2, 0.55, 0.62) * fresnel * 0.08;
    vec3 color = hide * (0.2 + 0.45 * wrap) + sheen + rim * uGlow;
    color += vec3(0.15, 0.45, 0.52) * pulse * 0.05 * uGlow;
    float alpha = 0.055 + fresnel * 0.03;
    if (vPart > 0.5 && vPart < 1.5) alpha = 0.14;
    // Faint absorbing tissue supports the particle volume; it must not add a
    // solid emissive plate when several fin surfaces overlap.
    gl_FragColor = vec4(clamp(color, 0.0, 0.4) * alpha * 0.55, clamp(alpha, 0.0, 0.16));
  }
`;

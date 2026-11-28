// Secondary jellyfish in render/ocean.ts share this tissue pair; keep its
// uniforms (uTime, uGlow, uPulseAge, uTint, uInner) stable.
export const tissueVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  uniform float uTime;
  void main() {
    vUv = uv;
    vec3 p = position;
    float flutter = sin(uv.x * 100.53 + uTime * 1.4) * 0.008 * pow(uv.y, 5.0);
    p.y += flutter;
    vec4 viewPosition = modelViewMatrix * vec4(p,1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = -viewPosition.xyz;
    gl_Position = projectionMatrix * viewPosition;
  }
`;
export const tissueFragment = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  uniform float uTime;
  uniform float uGlow;
  uniform float uPulseAge;
  uniform vec3 uTint;
  uniform float uInner;
  void main() {
    float t = vUv.y;
    float angle = vUv.x * 6.2831853;
    float fresnel = pow(1.0 - abs(dot(normalize(vNormal),normalize(vView))), 2.2);
    float canals = pow(0.5 + 0.5*cos(angle*16.0 + sin(t*8.0+sin(angle*3.0))*0.28), 65.0);
    float branches = pow(0.5 + 0.5*cos(angle*48.0 + sin(t*17.0 + angle*8.0)*1.1), 60.0);
    canals *= smoothstep(0.06,0.26,t);
    branches *= smoothstep(0.5,0.95,t)*0.17;
    float rim = exp(-pow((t-0.982)*100.0,2.0));
    float fibers = pow(0.5+0.5*sin(t*210.0+sin(angle*16.0)*1.0),12.0)*0.1;
    float wave = exp(-pow((t - uPulseAge*1.6)*8.0,2.0))*step(0.0,uPulseAge)*step(uPulseAge,1.5);
    float speckle = fract(sin(dot(floor(vUv*vec2(1100.0,600.0)),vec2(127.1,311.7)))*43758.5453);
    vec3 violet = vec3(0.43,0.18,0.85);
    vec3 cyan = uTint;
    vec3 color = mix(cyan,violet,0.25+0.25*sin(angle*3.0+t*3.0));
    float membrane = sin(angle*13.0 + t*14.0 + sin(angle*9.0-t*18.0)*0.7)*0.5+0.5;
    float glow = canals*0.25 + branches + rim*0.52 + wave*(0.5+canals*2.0);
    vec3 skin = color*(0.28+fresnel*0.55+fibers+speckle*0.04+membrane*0.12);
    vec3 emitted = color*glow*uGlow*1.25;
    float alpha = (0.14+fresnel*0.40+(canals+branches)*0.21+rim*0.25+wave*0.22)*uInner;
    gl_FragColor=vec4(skin+emitted,clamp(alpha,0.0,0.9));
  }
`;
// The hero bell is additive light, not a lit solid: a faint veil, a thin
// fresnel silhouette, fine radial canals and a luminous margin. The crown is
// kept dim so the dome never reads as an opaque plastic cap.
export const heroBellFragment = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  uniform float uTime;
  uniform float uGlow;
  uniform float uPulseAge;
  uniform vec3 uTint;
  uniform float uInner;
  void main() {
    float t = vUv.y;
    float angle = vUv.x * 6.2831853;
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    float fresnel = pow(1.0 - facing, 3.0);
    float closeness = smoothstep(18.0, 7.0, length(vView));
    float canal = pow(0.5 + 0.5*cos(angle*16.0 + sin(t*7.0 + angle*3.0)*0.18), 90.0) * smoothstep(0.08, 0.35, t);
    float seams = pow(0.5 + 0.5*cos(angle*32.0), 40.0) * smoothstep(0.72, 0.97, t);
    float striae = pow(0.5 + 0.5*cos(angle*96.0 + sin(t*11.0)*0.6), 22.0) * smoothstep(0.25, 0.92, t) * closeness;
    float rings = pow(0.5 + 0.5*sin(t*150.0 - uTime*0.4), 10.0) * smoothstep(0.62, 0.95, t) * closeness;
    float rim = exp(-pow((t - 0.985)*70.0, 2.0));
    float margin = smoothstep(0.15, 0.95, t);
    float wave = exp(-pow((t - uPulseAge*1.6)*8.0, 2.0)) * step(0.0, uPulseAge) * step(uPulseAge, 1.5);
    vec3 violet = vec3(0.46, 0.22, 0.92);
    vec3 color = mix(uTint, violet, 0.16 + 0.2*sin(angle*3.0 + t*2.5));
    float light = 0.022 + 0.05*margin
      + fresnel*(0.16 + 0.16*margin)
      + canal*0.24 + seams*0.12 + striae*0.11 + rings*0.07
      + rim*0.62 + wave*(0.3 + canal*1.1);
    gl_FragColor = vec4(color * light * uGlow * uInner, 1.0);
  }
`;
// Point dust sampled on the bell and gonads, carried by the contracting bell.
export const bellDustVertex = /* glsl */ `
  attribute vec2 aUv;
  attribute float aSeed;
  attribute float aKind;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPulseAge;
  varying float vLight;
  varying float vKind;
  void main() {
    vec3 p = position;
    p.y += sin(aUv.x*100.53 + uTime*1.4) * 0.008 * pow(aUv.y, 5.0);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float twinkle = 0.62 + 0.38*sin(uTime*(0.5 + aSeed*0.9) + aSeed*40.0);
    float wave = exp(-pow((aUv.y - uPulseAge*1.6)*8.0, 2.0)) * step(0.0, uPulseAge) * step(uPulseAge, 1.5);
    gl_PointSize = clamp((0.55 + aSeed*0.7) * uPixelRatio * 26.0 / max(1.0, -view.z), 1.0, 4.5);
    vLight = (mix(0.28, 1.0, aUv.y) * twinkle + wave*1.4) * mix(1.0, 0.85, aKind);
    vKind = aKind;
  }
`;
export const dustFragment = /* glsl */ `
  uniform vec3 uTint;
  uniform float uGlow;
  varying float vLight;
  varying float vKind;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    vec3 violet = vec3(0.62, 0.34, 0.92);
    vec3 color = mix(mix(uTint, vec3(0.78, 0.94, 1.0), 0.35), violet, vKind);
    gl_FragColor = vec4(color * vLight * uGlow * 0.42, exp(-r*r*4.0));
  }
`;
// Point dust riding the simulated tentacle chains.
export const strandDustVertex = /* glsl */ `
  attribute float aAlong;
  attribute float aSeed;
  attribute float aKind;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPulseAge;
  varying float vLight;
  varying float vKind;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    float traveling = exp(-pow((aAlong - (uPulseAge - 0.35)*0.62)*12.0, 2.0)) * step(0.3, uPulseAge) * step(uPulseAge, 2.5);
    float beads = pow(0.5 + 0.5*sin(aAlong*170.0 + aSeed*8.0 - uTime*0.8), 6.0);
    float fade = smoothstep(1.0, 0.7, aAlong);
    gl_PointSize = clamp((0.45 + aSeed*0.5) * uPixelRatio * 22.0 / max(1.0, -view.z), 1.0, 3.5);
    vLight = (0.32 + beads*0.6 + traveling*2.2) * fade * mix(1.0, 0.7, aKind);
    vKind = aKind * (0.35 + 0.35*sin(aSeed*12.0));
  }
`;
export const filamentVertex = /* glsl */ `
  attribute float along;
  attribute float strand;
  varying float vAlong;
  varying float vStrand;
  varying vec3 vNormal;
  varying vec3 vView;
  void main(){
    vAlong=along;vStrand=strand;
    vNormal=normalize(normalMatrix*normal);
    vec4 p=modelViewMatrix*vec4(position,1.0);
    vView=-p.xyz;gl_Position=projectionMatrix*p;
  }
`;
// Additive for both thread tentacles and oral ribbons: the ribbons glow at
// their folded edges and stay transparent where they face the camera.
export const filamentFragment = /* glsl */ `
  uniform float uTime;
  uniform float uPulseAge;
  uniform float uGlow;
  uniform vec3 uTint;
  uniform float uOral;
  varying float vAlong;
  varying float vStrand;
  varying vec3 vNormal;
  varying vec3 vView;
  void main(){
    float traveling=exp(-pow((vAlong-(uPulseAge-0.35)*0.62)*12.0,2.0))*step(0.3,uPulseAge)*step(uPulseAge,2.5);
    float beads=pow(0.5+0.5*sin(vAlong*170.0+vStrand*8.0),16.0);
    float fresnel=pow(1.0-abs(dot(normalize(vNormal),normalize(vView))),1.8);
    vec3 violet=vec3(0.5,0.16,0.9);
    vec3 color=mix(uTint,violet,mix(0.22,0.5,uOral)+0.25*sin(vStrand*3.7+vAlong*3.0));
    float fade=smoothstep(1.0,0.82,vAlong)*smoothstep(0.0,0.03,vAlong);
    float thread=0.24+beads*0.18+fresnel*0.2;
    float ribbon=0.035+fresnel*0.3;
    float brightness=(mix(thread,ribbon,uOral)+traveling*2.4)*uGlow;
    gl_FragColor=vec4(color*brightness,fade);
  }
`;
// Restrained marine snow suspended in the flat backdrop.
export const particleVertex = /* glsl */ `
  attribute float aSize; attribute float aPhase;
  uniform float uTime; uniform float uPixelRatio;
  varying float vAlpha;
  void main(){
    vec3 p=position;
    p.y=mod(position.y+uTime*(0.006+aPhase*0.01)+10.0,20.0)-10.0;
    p.x+=sin(uTime*0.07+aPhase*20.0)*0.12;
    vec4 view=modelViewMatrix*vec4(p,1.0);
    gl_Position=projectionMatrix*view;
    gl_PointSize=clamp(aSize*uPixelRatio*20.0/max(1.0,-view.z),1.0,4.0);
    vAlpha=(0.05+aPhase*0.2)*(1.0-smoothstep(4.0,26.0,-view.z))*smoothstep(1.2,3.0,-view.z);
  }
`;
export const particleFragment = /* glsl */ `
  varying float vAlpha;
  void main(){float r=length(gl_PointCoord-0.5)*2.0; if(r>1.0)discard;
  gl_FragColor=vec4(0.3,0.52,0.48,exp(-r*r*5.0)*vAlpha);}
`;

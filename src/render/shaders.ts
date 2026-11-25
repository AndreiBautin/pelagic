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
    float fresnel=pow(1.0-abs(dot(normalize(vNormal),normalize(vView))),1.5);
    vec3 violet=vec3(0.5,0.14,0.9);
    vec3 color=mix(uTint,violet,0.3+0.3*sin(vStrand*3.7+vAlong*3.0));
    float fade=smoothstep(1.0,0.88,vAlong);
    float brightness=(0.36+beads*0.22+fresnel*0.25+traveling*3.0)*uGlow;
    gl_FragColor=vec4(color*brightness,fade*mix(0.64,0.25+fresnel*0.5,uOral));
  }
`;
export const particleVertex = /* glsl */ `
  attribute float aSize; attribute float aPhase;
  uniform float uTime; uniform float uPixelRatio;
  varying float vAlpha;
  void main(){
    vec3 p=position;
    p.y=mod(position.y+uTime*(0.018+aPhase*0.02)+10.0,20.0)-10.0;
    p.x+=sin(uTime*0.1+aPhase*20.0)*0.16;
    vec4 view=modelViewMatrix*vec4(p,1.0);
    gl_Position=projectionMatrix*view;
    gl_PointSize=clamp(aSize*uPixelRatio*24.0/max(1.0,-view.z),1.0,7.0);
    vAlpha=(0.14+aPhase*0.4)*smoothstep(25.0,3.0,-view.z);
  }
`;
export const particleFragment = /* glsl */ `
  varying float vAlpha;
  void main(){float r=length(gl_PointCoord-0.5)*2.0; if(r>1.0)discard;
  gl_FragColor=vec4(0.25,0.64,0.72,exp(-r*r*5.0)*vAlpha);}
`;
export const waterVertex = /* glsl */ `
 varying vec3 vPosition;
 void main(){vPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
export const waterFragment = /* glsl */ `
 varying vec3 vPosition;uniform float uTime;
 void main(){
   vec3 d=normalize(vPosition);
   float upper=pow(max(0.0,d.y*0.5+0.5),5.0);
   float shafts=pow(0.5+0.5*sin(d.x*34.0+d.z*11.0+sin(uTime*0.06)*0.3),18.0);
   float light=pow(max(0.0,d.y),3.0)*shafts;
   vec3 color=vec3(0.0015,0.007,0.012)+vec3(0.003,0.025,0.032)*upper+vec3(0.005,0.018,0.025)*light;
   gl_FragColor=vec4(color,1.0);
 }
`;

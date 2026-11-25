import * as THREE from 'three';
import { OceanLife, type Animal, type OceanObject } from '../simulation/ocean';
import { seededRandom } from '../simulation/math';
import { tissueVertex, tissueFragment } from './shaders';

function disposeObject(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>(),
    materials = new Set<THREE.Material>();
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material])
        materials.add(material);
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
export class OceanRenderer {
  readonly root = new THREE.Group();
  private readonly life: OceanLife;
  private readonly clock: { value: number };
  private readonly fish: THREE.InstancedMesh;
  private readonly tails: THREE.InstancedMesh;
  private readonly eyes: THREE.InstancedMesh;
  private readonly pellets: THREE.InstancedMesh;
  private readonly swimmers = new Map<number, THREE.Group>();
  private readonly props = new Map<number, THREE.Group>();
  private readonly matrix = new THREE.Matrix4();
  private readonly orientation = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(1, 0, 0);
  private readonly local = new THREE.Matrix4();
  private readonly transform = new THREE.Matrix4();
  private readonly bend = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  constructor(scene: THREE.Scene, life: OceanLife) {
    this.life = life;
    this.clock = { value: 0 };
    scene.add(this.root);
    this.root.visible = false;
    this.root.add(new THREE.HemisphereLight(0x9fdcf2, 0x0b2535, 2));
    const light = new THREE.DirectionalLight(0xb7e4ff, 3.5);
    light.position.set(-3, 7, 5);
    this.root.add(light);
    const fill = new THREE.PointLight(0x39b7ce, 35, 18);
    fill.position.set(4, 2, -3);
    this.root.add(fill);
    const body = new THREE.SphereGeometry(0.16, 16, 10);
    body.scale(1.6, 0.9, 0.58);
    this.fish = new THREE.InstancedMesh(
      body,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 0.45,
        roughness: 0.3,
      }),
      72,
    );
    this.fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fish.frustumCulled = false;
    this.root.add(this.fish);
    const tail = new THREE.BufferGeometry();
    tail.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 0, 0, -0.22, 0.15, 0, -0.22, -0.15, 0],
        3,
      ),
    );
    tail.computeVertexNormals();
    this.tails = new THREE.InstancedMesh(
      tail,
      new THREE.MeshStandardMaterial({
        color: 0x4dc2d0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        metalness: 0.15,
        roughness: 0.4,
      }),
      72,
    );
    this.tails.frustumCulled = false;
    this.root.add(this.tails);
    this.eyes = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.025, 7, 5),
      new THREE.MeshBasicMaterial({ color: 0x07151b }),
      144,
    );
    this.eyes.frustumCulled = false;
    this.root.add(this.eyes);
    this.pellets = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.035, 7, 5),
      new THREE.MeshStandardMaterial({
        color: 0xe5b470,
        emissive: 0xb76b1b,
        emissiveIntensity: 0.4,
        roughness: 0.8,
      }),
      64,
    );
    this.pellets.frustumCulled = false;
    this.root.add(this.pellets);
    this.makeTank();
  }
  private makeTank(): void {
    const sand = new THREE.ShaderMaterial({
      uniforms: { uTime: this.clock },
      vertexShader: `varying vec3 vWorld;void main(){vWorld=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec3 vWorld;uniform float uTime;void main(){vec2 p=vWorld.xz;float grain=fract(sin(dot(floor(p*180.0),vec2(12.9898,78.233)))*43758.5453);float a=sin(p.x*4.0+sin(p.y*3.2+uTime*.22))+sin(p.y*4.7+sin(p.x*2.6-uTime*.19));float caustic=pow(1.0-abs(sin(a*2.0)),12.0);vec3 col=vec3(.055,.13,.16)+vec3(.04,.08,.09)*grain+vec3(.12,.29,.33)*caustic*.5;gl_FragColor=vec4(col,1.0);}`,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(13, 8), sand);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3.6;
    this.root.add(floor);
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(13.5, 0.18, 8.5),
      new THREE.MeshStandardMaterial({
        color: 0x091820,
        metalness: 0.7,
        roughness: 0.3,
      }),
    );
    base.position.y = -3.72;
    this.root.add(base);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(13, 7.2, 8),
      new THREE.MeshPhysicalMaterial({
        color: 0x328699,
        roughness: 0.1,
        metalness: 0,
        transparent: true,
        opacity: 0.035,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    this.root.add(glass);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 8),
      new THREE.ShaderMaterial({
        uniforms: { uTime: this.clock },
        vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader: `varying vec2 vUv;uniform float uTime;void main(){float wave=sin(vUv.x*70.0+sin(vUv.y*25.0+uTime*.6))*sin(vUv.y*48.0-uTime*.4);gl_FragColor=vec4(.15,.5,.63,.025+pow(abs(wave),14.0)*.14);}`,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    water.position.y = 3.6;
    water.rotation.x = -Math.PI / 2;
    this.root.add(water);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(13, 7.2, 8)),
      new THREE.LineBasicMaterial({
        color: 0x2d6d7a,
        transparent: true,
        opacity: 0.3,
      }),
    );
    this.root.add(edges);
  }
  private makeProp(object: OceanObject): THREE.Group {
    const group = new THREE.Group(),
      random = seededRandom(object.id * 73 + 51);
    group.position.set(object.position.x, object.position.y, object.position.z);
    if (object.kind === 'rock') {
      const geometry = new THREE.IcosahedronGeometry(object.size, 2);
      const position = geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        // Duplicated face vertices must share deformation to keep the shell closed.
        const variation =
          1 +
          0.12 *
            Math.sin(position.getX(i) * 4 + object.id) *
            Math.cos(position.getZ(i) * 3 + position.getY(i) * 2);
        position.setXYZ(
          i,
          position.getX(i) * variation,
          position.getY(i) * variation * 0.7,
          position.getZ(i) * variation,
        );
      }
      geometry.computeVertexNormals();
      const rock = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({
          color: 0x183d47,
          roughness: 0.92,
          metalness: 0.05,
        }),
      );
      rock.position.y = object.size * 0.4;
      group.add(rock);
    } else {
      const material = new THREE.ShaderMaterial({
        uniforms: { uTime: this.clock },
        vertexShader: `uniform float uTime;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;p.x+=sin(p.y*1.8+uTime*.65+modelMatrix[3].x)*p.y*.13;p.z+=cos(p.y*1.2+uTime*.45)*p.y*.06;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
        fragmentShader: `varying vec2 vUv;void main(){float vein=1.0-smoothstep(.0,.06,abs(vUv.x-.5));vec3 color=mix(vec3(.018,.10,.08),vec3(.04,.29,.22),vUv.y);gl_FragColor=vec4(color+vec3(.025,.06,.04)*vein,.92);}`,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
      });
      for (let leaf = 0; leaf < 7; leaf++) {
        const height = object.size * (0.7 + random() * 0.7),
          positions: number[] = [],
          uvs: number[] = [],
          indices: number[] = [];
        for (let j = 0; j <= 16; j++) {
          const t = j / 16,
            width = Math.sin(t * Math.PI) * (0.035 + height * 0.025);
          for (let side = 0; side < 2; side++) {
            positions.push(
              (side ? 1 : -1) * width + Math.sin(t * 2.7 + leaf) * 0.08 * t,
              t * height,
              0,
            );
            uvs.push(side, t);
          }
          if (j < 16) {
            const i = j * 2;
            indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
          }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(positions, 3),
        );
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(indices);
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.y = leaf * 0.9;
        mesh.position.x = (random() - 0.5) * 0.25;
        mesh.position.z = (random() - 0.5) * 0.25;
        group.add(mesh);
      }
    }
    this.root.add(group);
    return group;
  }
  private makeRay(animal: Animal): THREE.Group {
    const group = new THREE.Group(),
      positions: number[] = [],
      indices: number[] = [];
    for (let j = 0; j <= 14; j++)
      for (let i = 0; i <= 18; i++) {
        const u = (i / 18) * 2 - 1,
          v = j / 14,
          width = 0.12 + Math.pow(Math.sin(v * Math.PI), 0.7) * 1.1;
        positions.push((v - 0.5) * 1.25, 0.07 * (1 - u * u), u * width);
        if (j < 14 && i < 18) {
          const a = j * 19 + i;
          indices.push(a, a + 1, a + 19, a + 1, a + 20, a + 19);
        }
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3).setUsage(
        THREE.DynamicDrawUsage,
      ),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const body = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color: 0x3c889b,
        roughness: 0.5,
        metalness: 0.15,
        side: THREE.DoubleSide,
      }),
    );
    group.add(body);
    group.userData.base = new Float32Array(positions);
    group.userData.body = body;
    const tail = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.5, 0, 0),
          new THREE.Vector3(-1.2, 0.02, 0),
          new THREE.Vector3(-1.8, 0.1, 0.05),
        ]),
        20,
        0.012,
        5,
        false,
      ),
      new THREE.MeshStandardMaterial({ color: 0x266174, roughness: 0.5 }),
    );
    group.add(tail);
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x06161c });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 9, 6),
        eyeMaterial,
      );
      eye.position.set(0.27, 0.13, side * 0.23);
      group.add(eye);
    }
    group.scale.setScalar(animal.size);
    this.root.add(group);
    return group;
  }
  private makeJelly(animal: Animal): THREE.Group {
    const group = new THREE.Group();
    const geometry = new THREE.SphereGeometry(
      1,
      48,
      28,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.55,
    );
    geometry.scale(1, 0.75, 1);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const bell = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: tissueVertex,
        fragmentShader: tissueFragment,
        uniforms: {
          uTime: this.clock,
          uGlow: { value: 0.8 },
          uPulseAge: { value: 100 },
          uTint: { value: new THREE.Color(0.3, 0.55, 1) },
          uInner: { value: 1 },
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    group.add(bell);
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const points = Array.from(
        { length: 25 },
        (_, j) =>
          new THREE.Vector3(
            Math.cos(angle) * 0.96 + Math.sin(j * 0.15 + angle) * j * 0.006,
            -0.14 - j * 0.105,
            Math.sin(angle) * 0.96,
          ),
      );
      const geometry = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points),
        24,
        0.012,
        4,
        false,
      );
      const material = new THREE.MeshBasicMaterial({
        color: i % 3 ? 0x509ecb : 0x9b79d2,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uOceanTime = this.clock;
        shader.vertexShader =
          'uniform float uOceanTime;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.x+=sin(position.y*2.0+uOceanTime*.7)*abs(position.y)*.07;transformed.z+=cos(position.y*1.5+uOceanTime*.5)*abs(position.y)*.06;',
        );
      };
      group.add(new THREE.Mesh(geometry, material));
    }
    group.scale.setScalar(animal.size);
    this.root.add(group);
    return group;
  }
  update(): void {
    this.clock.value = this.life.time;
    for (const [id, group] of this.props)
      if (!this.life.objects.some((object) => object.id === id)) {
        this.root.remove(group);
        disposeObject(group);
        this.props.delete(id);
      }
    for (const object of this.life.objects)
      if (!this.props.has(object.id))
        this.props.set(object.id, this.makeProp(object));
    for (const [id, group] of this.swimmers)
      if (!this.life.animals.some((animal) => animal.id === id)) {
        this.root.remove(group);
        disposeObject(group);
        this.swimmers.delete(id);
      }
    let fishCount = 0;
    for (const animal of this.life.animals) {
      const { position, velocity, size } = animal;
      this.position.set(position.x, position.y, position.z);
      this.direction.set(velocity.x, velocity.y, velocity.z).normalize();
      if (this.direction.lengthSq() < 0.1) this.direction.copy(this.forward);
      this.orientation.setFromUnitVectors(this.forward, this.direction);
      if (animal.species === 'fish') {
        this.scale.setScalar(size);
        this.matrix.compose(this.position, this.orientation, this.scale);
        this.fish.setMatrixAt(fishCount, this.matrix);
        this.color.setHSL(
          animal.id % 5 === 0 ? 0.085 : 0.49 + (animal.id % 7) * 0.012,
          0.5,
          0.43 + (animal.id % 3) * 0.08,
        );
        this.fish.setColorAt(fishCount, this.color);
        this.local.makeTranslation(-0.21, 0, 0);
        this.local.multiply(
          this.bend.makeRotationY(
            Math.sin(this.life.time * 9 + animal.id) * 0.5,
          ),
        );
        this.tails.setMatrixAt(
          fishCount,
          this.transform.copy(this.matrix).multiply(this.local),
        );
        for (let side = 0; side < 2; side++) {
          this.local.makeTranslation(0.13, 0.035, side ? 0.085 : -0.085);
          this.eyes.setMatrixAt(
            fishCount * 2 + side,
            this.transform.copy(this.matrix).multiply(this.local),
          );
        }
        fishCount++;
      } else {
        let group = this.swimmers.get(animal.id);
        if (!group) {
          group =
            animal.species === 'ray'
              ? this.makeRay(animal)
              : this.makeJelly(animal);
          this.swimmers.set(animal.id, group);
        }
        group.position.copy(this.position);
        if (animal.species === 'ray') {
          group.quaternion.copy(this.orientation);
          const body = group.userData.body as THREE.Mesh<THREE.BufferGeometry>;
          const base = group.userData.base as Float32Array;
          const points = body.geometry.getAttribute('position');
          for (let i = 0; i < points.count; i++) {
            const z = base[i * 3 + 2]!;
            points.setY(
              i,
              base[i * 3 + 1]! +
                Math.sin(this.life.time * 1.8 - Math.abs(z) * 1.6 + animal.id) *
                  Math.pow(Math.abs(z), 1.4) *
                  0.3,
            );
          }
          points.needsUpdate = true;
          body.geometry.computeVertexNormals();
        } else {
          const pulse = Math.pow(
            (Math.sin(this.life.time * 2.1 + animal.id) + 1) * 0.5,
            3,
          );
          group.scale.set(
            size * (1 - pulse * 0.13),
            size * (1 + pulse * 0.1),
            size * (1 - pulse * 0.13),
          );
        }
      }
    }
    this.fish.count = this.tails.count = fishCount;
    this.eyes.count = fishCount * 2;
    this.fish.instanceMatrix.needsUpdate =
      this.tails.instanceMatrix.needsUpdate =
      this.eyes.instanceMatrix.needsUpdate =
        true;
    if (this.fish.instanceColor) this.fish.instanceColor.needsUpdate = true;
    this.pellets.count = this.life.food.length;
    for (let i = 0; i < this.life.food.length; i++) {
      const p = this.life.food[i]!.position;
      this.matrix.makeTranslation(p.x, p.y, p.z);
      this.pellets.setMatrixAt(i, this.matrix);
    }
    this.pellets.instanceMatrix.needsUpdate = true;
  }
}

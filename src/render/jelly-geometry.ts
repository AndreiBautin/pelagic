import { bellPoint } from '../simulation/math';

/** Indexed triangle surface in bell-local space. No Three.js resources. */
export interface SurfaceMesh {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

/** Tapered tube whose shader attributes match the hero filament material. */
export interface FilamentMesh {
  oral: boolean;
  positions: Float32Array;
  normals: Float32Array;
  along: Float32Array;
  strand: Float32Array;
  indices: Uint32Array;
}

export interface CurveMesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

const BELL_RADIAL = 64;
const BELL_VERTICAL = 28;
const MARGIN_TENTACLES = 8;
const ORAL_ARMS = 4;

function normalize(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function cross(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/** Scalloped cap sampled from the same bell used by the hero creature. */
export function scallopedBell(
  radial = BELL_RADIAL,
  vertical = BELL_VERTICAL,
): SurfaceMesh {
  const positions = new Float32Array((radial + 1) * (vertical + 1) * 3);
  const uvs = new Float32Array((radial + 1) * (vertical + 1) * 2);
  const indices = new Uint32Array(radial * vertical * 6);
  let index = 0;
  for (let j = 0; j <= vertical; j++) {
    const v = j / vertical;
    for (let i = 0; i <= radial; i++) {
      const u = i / radial;
      const point = bellPoint(u * Math.PI * 2, v);
      const vertex = (j * (radial + 1) + i) * 3;
      positions[vertex] = point.x;
      positions[vertex + 1] = point.y;
      positions[vertex + 2] = point.z;
      uvs[(j * (radial + 1) + i) * 2] = u;
      uvs[(j * (radial + 1) + i) * 2 + 1] = v;
      if (j < vertical && i < radial) {
        const a = j * (radial + 1) + i;
        const b = a + radial + 1;
        indices[index++] = a;
        indices[index++] = b;
        indices[index++] = a + 1;
        indices[index++] = b;
        indices[index++] = b + 1;
        indices[index++] = a + 1;
      }
    }
  }
  return { positions, uvs, indices };
}

function centerline(
  angle: number,
  oral: boolean,
  length: number,
  samples: number,
): [number, number, number][] {
  const anchor = bellPoint(angle, oral ? 0.36 : 0.98);
  const points: [number, number, number][] = [];
  for (let j = 0; j < samples; j++) {
    const t = j / (samples - 1);
    const curl = oral
      ? Math.sin(t * Math.PI) * 0.22
      : Math.sin(t * 2.4 + angle) * 0.05 * t;
    const drift = oral
      ? Math.sin(t * 9 + angle) * Math.sin(t * Math.PI) * 0.08
      : Math.sin(t * 6 + angle) * 0.03 * t;
    points.push([
      anchor.x + Math.cos(angle) * curl + Math.cos(angle + 1.2) * drift,
      (oral ? 0.22 : anchor.y) - t * length,
      anchor.z + Math.sin(angle) * curl + Math.sin(angle + 1.2) * drift,
    ]);
  }
  return points;
}

function filamentTube(
  strand: number,
  angle: number,
  oral: boolean,
  length: number,
  samples: number,
  sides: number,
): FilamentMesh {
  const centers = centerline(angle, oral, length, samples);
  const tangents = centers.map((_, j) => {
    const before = centers[Math.max(0, j - 1)]!;
    const after = centers[Math.min(samples - 1, j + 1)]!;
    return normalize(
      after[0] - before[0],
      after[1] - before[1],
      after[2] - before[2],
    );
  });
  let transported = normalize(
    ...cross(
      tangents[0]!,
      Math.abs(tangents[0]![2]) < 0.9 ? [0, 0, 1] : [1, 0, 0],
    ),
  );
  const frames = tangents.map((tangent) => {
    const projected =
      transported[0] * tangent[0] +
      transported[1] * tangent[1] +
      transported[2] * tangent[2];
    transported = normalize(
      transported[0] - tangent[0] * projected,
      transported[1] - tangent[1] * projected,
      transported[2] - tangent[2] * projected,
    );
    return transported;
  });
  const positions = new Float32Array(samples * sides * 3);
  const normals = new Float32Array(samples * sides * 3);
  const along = new Float32Array(samples * sides);
  const strandAttr = new Float32Array(samples * sides);
  const indices = new Uint32Array((samples - 1) * sides * 6);
  let index = 0;
  for (let j = 0; j < samples; j++) {
    const t = j / (samples - 1);
    const tangent = tangents[j]!;
    const normal = frames[j]!;
    const binormal = normalize(...cross(tangent, normal));
    const taper = Math.max(0.08, Math.pow(1 - t, 0.62));
    const radius = (oral ? 0.042 : 0.01) * taper;
    const wide = oral ? 2.35 : 1;
    const flat = oral ? 0.28 : 1;
    const twist = oral ? t * 6 + angle : 0;
    const center = centers[j]!;
    for (let s = 0; s < sides; s++) {
      const theta = (s / sides) * Math.PI * 2 + twist;
      const cosine = Math.cos(theta);
      const sine = Math.sin(theta);
      const offset = [
        (normal[0] * cosine * wide + binormal[0] * sine * flat) * radius,
        (normal[1] * cosine * wide + binormal[1] * sine * flat) * radius,
        (normal[2] * cosine * wide + binormal[2] * sine * flat) * radius,
      ];
      const vertex = j * sides + s;
      positions[vertex * 3] = center[0] + offset[0]!;
      positions[vertex * 3 + 1] = center[1] + offset[1]!;
      positions[vertex * 3 + 2] = center[2] + offset[2]!;
      const direction = normalize(
        normal[0] * cosine + binormal[0] * sine,
        normal[1] * cosine + binormal[1] * sine,
        normal[2] * cosine + binormal[2] * sine,
      );
      normals[vertex * 3] = direction[0];
      normals[vertex * 3 + 1] = direction[1];
      normals[vertex * 3 + 2] = direction[2];
      along[vertex] = t;
      strandAttr[vertex] = strand;
      if (j < samples - 1) {
        const next = vertex + sides;
        const neighbor = j * sides + ((s + 1) % sides);
        indices[index++] = vertex;
        indices[index++] = next;
        indices[index++] = neighbor;
        indices[index++] = neighbor;
        indices[index++] = next;
        indices[index++] = neighbor + sides;
      }
    }
  }
  return {
    oral,
    positions,
    normals,
    along,
    strand: strandAttr,
    indices,
  };
}

/** Eight marginal tentacles and four broader oral arms, one supporting animal. */
export function supportingFilaments(): FilamentMesh[] {
  const meshes: FilamentMesh[] = [];
  for (let i = 0; i < MARGIN_TENTACLES; i++) {
    const angle = (i / MARGIN_TENTACLES) * Math.PI * 2;
    meshes.push(
      filamentTube(i, angle, false, 1.55 + 0.22 * Math.sin(i * 1.7), 22, 5),
    );
  }
  for (let i = 0; i < ORAL_ARMS; i++) {
    const angle = (i / ORAL_ARMS) * Math.PI * 2 + Math.PI / 4;
    meshes.push(filamentTube(MARGIN_TENTACLES + i, angle, true, 1.2, 20, 6));
  }
  return meshes;
}

function tubeOnCurve(
  centers: [number, number, number][],
  radius: number,
  sides: number,
  closed: boolean,
): CurveMesh {
  const rings = centers.length;
  const positions = new Float32Array(rings * sides * 3);
  const normals = new Float32Array(rings * sides * 3);
  const quads = closed ? rings : rings - 1;
  const indices = new Uint32Array(quads * sides * 6);
  let index = 0;
  for (let j = 0; j < rings; j++) {
    const center = centers[j]!;
    const outward = normalize(center[0], 0, center[2]);
    for (let s = 0; s < sides; s++) {
      const theta = (s / sides) * Math.PI * 2;
      const normal = normalize(
        outward[0] * Math.cos(theta),
        Math.sin(theta),
        outward[2] * Math.cos(theta),
      );
      const vertex = j * sides + s;
      positions[vertex * 3] = center[0] + normal[0] * radius;
      positions[vertex * 3 + 1] = center[1] + normal[1] * radius;
      positions[vertex * 3 + 2] = center[2] + normal[2] * radius;
      normals[vertex * 3] = normal[0];
      normals[vertex * 3 + 1] = normal[1];
      normals[vertex * 3 + 2] = normal[2];
      const nextRing = closed ? (j + 1) % rings : j + 1;
      if (nextRing !== j && (closed || j < rings - 1)) {
        const a = vertex;
        const b = nextRing * sides + s;
        const c = j * sides + ((s + 1) % sides);
        const d = nextRing * sides + ((s + 1) % sides);
        indices[index++] = a;
        indices[index++] = b;
        indices[index++] = c;
        indices[index++] = c;
        indices[index++] = b;
        indices[index++] = d;
      }
    }
  }
  return { positions, normals, indices };
}

/** Luminous margin following the scalloped rim. */
export function marginRing(segments = 96): CurveMesh {
  const centers = Array.from({ length: segments }, (_, i) => {
    const point = bellPoint((i / segments) * Math.PI * 2, 0.99);
    return [point.x, point.y, point.z] as [number, number, number];
  });
  return tubeOnCurve(centers, 0.0065, 6, true);
}

/** A few radial canals inside the bell, fewer than the hero's sixteen. */
export function radialCanals(count = 8): CurveMesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const samples = 18;
  const sides = 4;
  for (let canal = 0; canal < count; canal++) {
    const angle = (canal / count) * Math.PI * 2;
    const centers = Array.from({ length: samples }, (_, j) => {
      const point = bellPoint(angle, 0.12 + (j / (samples - 1)) * 0.86);
      return [point.x * 0.96, point.y * 0.96, point.z * 0.96] as [
        number,
        number,
        number,
      ];
    });
    const tube = tubeOnCurve(centers, 0.0045, sides, false);
    const offset = positions.length / 3;
    positions.push(...tube.positions);
    normals.push(...tube.normals);
    indices.push(...tube.indices.map((vertex) => vertex + offset));
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    indices: Uint32Array.from(indices),
  };
}

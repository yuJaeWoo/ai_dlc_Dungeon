// 주사위 여섯 모양의 기하, "이 눈이 위"인 자세, 시간에 따른 움직임 (WP-8, WP-9).
// 순수한 계산이다. 그리기(three.js)와 시계, 난수를 모른다. 난수는 받아서 쓴다.
import type { DieShape } from "./rollPlan";

export type Vec3 = readonly [number, number, number];
/** x, y, z, w */
export type Quat = readonly [number, number, number, number];

// ---------------------------------------------------------------------------
// 벡터와 회전
// ---------------------------------------------------------------------------

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3): number => Math.sqrt(dot(a, a));
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / length(a));

const UP: Vec3 = [0, 1, 0];
/** 위에서 내려다보는 화면에서 "글자의 위"가 향하는 쪽 */
const SCREEN_UP: Vec3 = [0, 0, -1];
const IDENTITY: Quat = [0, 0, 0, 1];

export function axisAngle(axis: Vec3, angle: number): Quat {
  const unit = normalize(axis);
  const s = Math.sin(angle / 2);
  return [unit[0] * s, unit[1] * s, unit[2] * s, Math.cos(angle / 2)];
}

/** a를 먼저, 그다음 b를 돌리는 회전 (b ∘ a) */
export function compose(b: Quat, a: Quat): Quat {
  const [bx, by, bz, bw] = b;
  const [ax, ay, az, aw] = a;
  return [
    bw * ax + bx * aw + by * az - bz * ay,
    bw * ay - bx * az + by * aw + bz * ax,
    bw * az + bx * ay - by * ax + bz * aw,
    bw * aw - bx * ax - by * ay - bz * az,
  ];
}

export function rotate(v: Vec3, q: Quat): Vec3 {
  const u: Vec3 = [q[0], q[1], q[2]];
  const t = scale(cross(u, v), 2);
  return add(add(v, scale(t, q[3])), cross(u, t));
}

/** 단위 벡터 a를 단위 벡터 b로 옮기는 가장 짧은 회전 */
export function between(a: Vec3, b: Vec3): Quat {
  const d = dot(a, b);
  if (d > 1 - 1e-9) return IDENTITY;
  if (d < -1 + 1e-9) {
    // 정반대다. a에 수직인 아무 축으로 반 바퀴
    const helper: Vec3 = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    return axisAngle(cross(a, helper), Math.PI);
  }
  return axisAngle(cross(a, b), Math.acos(d));
}

// ---------------------------------------------------------------------------
// 모양
// ---------------------------------------------------------------------------

export interface DieFace {
  /** 꼭짓점의 번호. 밖에서 볼 때 시계 반대 방향 */
  indices: number[];
  normal: Vec3;
  center: Vec3;
}

export interface DieLabel {
  /** 적을 수 (1부터). d10의 0은 10으로 적는다 */
  value: number;
  position: Vec3;
  normal: Vec3;
  /** 글자의 위쪽 */
  up: Vec3;
  /** 글자가 들어갈 정사각형의 한 변 */
  size: number;
}

export interface DieGeometry {
  shape: DieShape;
  vertices: Vec3[];
  faces: DieFace[];
  labels: DieLabel[];
  /** 눈마다 "이 방향이 위를 보면 그 눈이 나온 것"인 방향. d4는 꼭짓점, 나머지는 면의 법선 */
  tops: Map<number, { direction: Vec3; up: Vec3 }>;
}

const PHI = (1 + Math.sqrt(5)) / 2;

const signs = (v: Vec3): Vec3[] => {
  const out: Vec3[] = [];
  for (const sx of v[0] === 0 ? [1] : [1, -1]) {
    for (const sy of v[1] === 0 ? [1] : [1, -1]) {
      for (const sz of v[2] === 0 ? [1] : [1, -1]) out.push([v[0] * sx, v[1] * sy, v[2] * sz]);
    }
  }
  return out;
};

const CUBE = signs([1, 1, 1]);
const AXES: Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, -1, 0],
  [0, 0, -1],
];
const ICOSA = [...signs([0, 1, PHI]), ...signs([1, PHI, 0]), ...signs([PHI, 0, 1])];
const DODECA = [
  ...CUBE,
  ...signs([0, PHI, 1 / PHI]),
  ...signs([1 / PHI, 0, PHI]),
  ...signs([PHI, 1 / PHI, 0]),
];

const centroid = (points: Vec3[]): Vec3 =>
  scale(
    points.reduce<Vec3>((sum, point) => add(sum, point), [0, 0, 0]),
    1 / points.length,
  );

/** 한 평면에 놓인 꼭짓점들을 밖에서 볼 때 시계 반대 방향으로 늘어놓는다 */
function ordered(vertices: Vec3[], indices: number[], normal: Vec3): number[] {
  const center = centroid(indices.map((index) => vertices[index] as Vec3));
  const first = normalize(sub(vertices[indices[0] as number] as Vec3, center));
  const side = cross(normal, first);
  const angle = (index: number): number => {
    const offset = sub(vertices[index] as Vec3, center);
    return Math.atan2(dot(offset, side), dot(offset, first));
  };
  return [...indices].sort((a, b) => angle(a) - angle(b));
}

/** 볼록한 다면체의 면: 주어진 방향으로 가장 멀리 있는 꼭짓점들 */
function faceToward(vertices: Vec3[], direction: Vec3): DieFace {
  const unit = normalize(direction);
  const reach = Math.max(...vertices.map((vertex) => dot(vertex, unit)));
  const indices = vertices
    .map((vertex, index) => ({ index, distance: dot(vertex, unit) }))
    .filter((entry) => entry.distance > reach - 1e-6)
    .map((entry) => entry.index);
  const sorted = ordered(vertices, indices, unit);
  return {
    indices: sorted,
    normal: unit,
    center: centroid(sorted.map((index) => vertices[index] as Vec3)),
  };
}

/** 면의 중심에서 가장 가까운 모서리까지의 거리 */
function inradius(vertices: Vec3[], face: DieFace): number {
  let nearest = Infinity;
  face.indices.forEach((index, position) => {
    const a = vertices[index] as Vec3;
    const b = vertices[face.indices[(position + 1) % face.indices.length] as number] as Vec3;
    const edge = normalize(sub(b, a));
    const offset = sub(face.center, a);
    nearest = Math.min(nearest, length(sub(offset, scale(edge, dot(offset, edge)))));
  });
  return nearest;
}

/** 마주 보는 면의 합이 (면의 수 + 1)이 되게 눈을 붙인다 */
function numbered(faces: DieFace[]): number[] {
  const values = new Array<number>(faces.length).fill(0);
  let next = 1;
  faces.forEach((face, index) => {
    if (values[index] !== 0) return;
    const opposite = faces.findIndex((other) => dot(other.normal, face.normal) < -1 + 1e-6);
    values[index] = next;
    if (opposite !== -1) values[opposite] = faces.length + 1 - next;
    next += 1;
  });
  return values;
}

function build(
  shape: DieShape,
  rawVertices: Vec3[],
  faces: DieFace[],
  upOf: (face: DieFace, vertices: Vec3[]) => Vec3,
  labelScale: number,
): DieGeometry {
  // 모양마다 크기가 비슷해 보이도록 바깥 반지름을 1로 맞춘다
  const radius = Math.max(...rawVertices.map(length));
  const vertices = rawVertices.map((vertex) => scale(vertex, 1 / radius));
  const scaled = faces.map((face) => ({ ...face, center: scale(face.center, 1 / radius) }));
  const values = numbered(scaled);
  const labels: DieLabel[] = [];
  const tops: DieGeometry["tops"] = new Map();
  scaled.forEach((face, index) => {
    const value = values[index] as number;
    const up = upOf(face, vertices);
    labels.push({
      value,
      position: face.center,
      normal: face.normal,
      up,
      size: inradius(vertices, face) * labelScale,
    });
    tops.set(value, { direction: face.normal, up });
  });
  return { shape, vertices, faces: scaled, labels, tops };
}

/** 면의 중심에서 한 점을 향하는, 면 위의 단위 벡터 */
const toward = (face: DieFace, point: Vec3): Vec3 => {
  const offset = sub(point, face.center);
  return normalize(sub(offset, scale(face.normal, dot(offset, face.normal))));
};
const towardFirstVertex = (face: DieFace, vertices: Vec3[]): Vec3 =>
  toward(face, vertices[face.indices[0] as number] as Vec3);
const towardFirstEdge = (face: DieFace, vertices: Vec3[]): Vec3 =>
  toward(
    face,
    centroid([
      vertices[face.indices[0] as number] as Vec3,
      vertices[face.indices[1] as number] as Vec3,
    ]),
  );

function d4(): DieGeometry {
  const radius = Math.sqrt(3);
  const vertices: Vec3[] = (
    [
      [1, 1, 1],
      [1, -1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
    ] as Vec3[]
  ).map((vertex) => scale(vertex, 1 / radius));
  // 면은 꼭짓점 하나의 맞은편이다
  const faces = vertices.map((vertex) => faceToward(vertices, scale(vertex, -1)));
  const labels: DieLabel[] = [];
  const tops: DieGeometry["tops"] = new Map();
  // 눈은 꼭짓점에 붙는다. 면마다 세 꼭짓점 곁에 그 꼭짓점의 눈을 적는다
  faces.forEach((face) => {
    const size = inradius(vertices, face) * 0.62;
    for (const index of face.indices) {
      const vertex = vertices[index] as Vec3;
      labels.push({
        value: index + 1,
        position: add(face.center, scale(sub(vertex, face.center), 0.48)),
        normal: face.normal,
        up: toward(face, vertex),
        size,
      });
    }
  });
  vertices.forEach((vertex, index) => {
    const other = vertices[(index + 1) % vertices.length] as Vec3;
    const unit = normalize(vertex);
    tops.set(index + 1, {
      direction: unit,
      up: normalize(sub(other, scale(unit, dot(other, unit)))),
    });
  });
  return { shape: "d4", vertices, faces, labels, tops };
}

function d10(): DieGeometry {
  // 오각 엇쌍뿔. 연 모양의 면이 평면이 되려면 띠의 높이가 꼭대기 높이 × tan²(18°)여야 한다
  const apex = 1;
  const band = apex * Math.tan(Math.PI / 10) ** 2;
  const vertices: Vec3[] = [
    [0, apex, 0],
    [0, -apex, 0],
  ];
  for (let index = 0; index < 10; index += 1) {
    const angle = (index * Math.PI) / 5;
    vertices.push([Math.cos(angle), index % 2 === 0 ? band : -band, Math.sin(angle)]);
  }
  const ring = (index: number): number => 2 + ((index + 10) % 10);
  const faces: DieFace[] = [];
  for (let index = 0; index < 10; index += 1) {
    // 낮은 띠의 점을 끝으로 하는 연은 위 꼭대기에, 높은 띠의 점을 끝으로 하는 연은 아래 꼭대기에 닿는다
    const top = index % 2 === 1;
    const corners = [top ? 0 : 1, ring(index - 1), ring(index), ring(index + 1)];
    const [a, b, c] = corners.map((corner) => vertices[corner] as Vec3) as [Vec3, Vec3, Vec3];
    let normal = normalize(cross(sub(b, a), sub(c, a)));
    if (dot(normal, centroid(corners.map((corner) => vertices[corner] as Vec3))) < 0) {
      normal = scale(normal, -1);
    }
    const sorted = ordered(vertices, corners, normal);
    faces.push({
      indices: sorted,
      normal,
      center: centroid(sorted.map((corner) => vertices[corner] as Vec3)),
    });
  }
  // 글자의 위는 꼭대기 쪽이다
  return build(
    "d10",
    vertices,
    faces,
    (face, scaledVertices) => {
      const tip = face.indices.find((index) => index < 2) as number;
      return toward(face, scaledVertices[tip] as Vec3);
    },
    1.15,
  );
}

function make(shape: DieShape): DieGeometry {
  switch (shape) {
    case "d4":
      return d4();
    case "d6":
      return build(
        "d6",
        CUBE,
        AXES.map((axis) => faceToward(CUBE, axis)),
        towardFirstEdge,
        1.3,
      );
    case "d8":
      return build(
        "d8",
        AXES,
        CUBE.map((corner) => faceToward(AXES, corner)),
        towardFirstVertex,
        1.25,
      );
    case "d10":
      return d10();
    case "d12":
      return build(
        "d12",
        DODECA,
        ICOSA.map((point) => faceToward(DODECA, point)),
        towardFirstVertex,
        1.2,
      );
    case "d20":
      return build(
        "d20",
        ICOSA,
        DODECA.map((point) => faceToward(ICOSA, point)),
        towardFirstVertex,
        1.2,
      );
  }
}

const cache = new Map<DieShape, DieGeometry>();

export function geometryOf(shape: DieShape): DieGeometry {
  const found = cache.get(shape);
  if (found !== undefined) return found;
  const created = make(shape);
  cache.set(shape, created);
  return created;
}

/** 모양의 눈들. 1부터 면의 수까지 */
export function facesOf(shape: DieShape): number[] {
  return [...geometryOf(shape).tops.keys()].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// 자세와 움직임
// ---------------------------------------------------------------------------

/** 그 눈이 위를 보고, 글자가 화면에서 바로 서는 자세 */
export function restingRotation(shape: DieShape, face: number): Quat {
  const top = geometryOf(shape).tops.get(face);
  if (top === undefined) throw new RangeError(`${shape}에 눈 ${face}은(는) 없다`);
  const lift = between(top.direction, UP);
  const up = rotate(top.up, lift);
  // 위를 본 채로 수직축을 돌려 글자를 세운다
  const turn = Math.atan2(cross(up, SCREEN_UP)[1], dot(up, SCREEN_UP));
  return compose(axisAngle(UP, turn), lift);
}

/** 지금 자세에서 위를 보고 있는 눈 */
export function faceUp(shape: DieShape, rotation: Quat): number {
  let best = 0;
  let highest = -Infinity;
  for (const [value, top] of geometryOf(shape).tops) {
    const height = rotate(top.direction, rotation)[1];
    if (height > highest) {
      highest = height;
      best = value;
    }
  }
  return best;
}

export interface Throw {
  /** 굴러 들어오는 곳 */
  from: Vec3;
  /** 멈추는 자리 */
  slot: Vec3;
  /** 구르는 축과 바퀴 수 */
  axis: Vec3;
  turns: number;
  /** 튀는 높이 */
  bounce: number;
}

export interface Pose {
  position: Vec3;
  rotation: Quat;
}

/** 멈춘 뒤 결과를 보여 주며 머무는 시간. 연출의 길이 안에 든다 (WP-9) */
export const HOLD_MS = 300;
const SPACING = 2.4;
const PER_ROW = 4;

/** 주사위가 멈출 자리. 가운데에 맞춰 줄을 세운다 */
export function slotOf(index: number, count: number): Vec3 {
  const rows = Math.ceil(count / PER_ROW);
  const row = Math.floor(index / PER_ROW);
  const inRow = row === rows - 1 ? count - row * PER_ROW : PER_ROW;
  const column = index - row * PER_ROW;
  return [(column - (inRow - 1) / 2) * SPACING, 0, (row - (rows - 1) / 2) * SPACING];
}

/** 던지기 하나를 정한다. random은 0 이상 1 미만의 수를 낸다 */
export function planThrow(index: number, count: number, random: () => number): Throw {
  const slot = slotOf(index, count);
  const side = random() < 0.5 ? -1 : 1;
  const axis: Vec3 = [random() - 0.5, (random() - 0.5) * 0.6, random() - 0.5];
  return {
    from: [slot[0] + side * (5 + random() * 2), 0, slot[2] + (random() - 0.5) * 3],
    slot,
    axis: length(axis) < 1e-3 ? [1, 0, 0] : normalize(axis),
    turns: 2 + random() * 1.5,
    bounce: 1.2 + random() * 0.8,
  };
}

/** 시작한 지 elapsedMs가 지났을 때의 자세. 끝에서는 정확히 "그 눈이 위"다. */
export function poseAt(
  shape: DieShape,
  face: number,
  toss: Throw,
  elapsedMs: number,
  durationMs: number,
): Pose {
  const rest = restingRotation(shape, face);
  const moving = Math.max(1, durationMs - HOLD_MS);
  const progress = Math.min(1, Math.max(0, elapsedMs / moving));
  if (progress >= 1) return { position: toss.slot, rotation: rest };
  // 빠르게 들어와 천천히 멈춘다
  const eased = 1 - (1 - progress) ** 3;
  const left = 1 - eased;
  const spin = axisAngle(toss.axis, left * toss.turns * Math.PI * 2);
  const travel = add(toss.from, scale(sub(toss.slot, toss.from), eased));
  const height = toss.bounce * left * Math.abs(Math.cos(progress * Math.PI * 2.5));
  return { position: [travel[0], height, travel[2]], rotation: compose(spin, rest) };
}

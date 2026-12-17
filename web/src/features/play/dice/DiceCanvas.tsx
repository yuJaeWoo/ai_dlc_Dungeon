// 입체 주사위를 그린다 (WP-8 ~ 10). three.js를 아는 곳은 이 파일뿐이고, 따로 받는 묶음이다.
// 계산은 하지 않는다: 모양과 자세는 diceGeometry가, 굴림의 끝은 일꾼의 시계가 정한다.
// 그리기가 멈추거나 느려도 결과는 제때 나온다.
"use client";

import { useEffect, useRef } from "react";
import {
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Scene,
  Vector3,
  WebGLRenderer,
  type Material,
  type Texture,
} from "three";
import { DICE_COLORS } from "@/lib/theme";
import {
  HOLD_MS,
  cross,
  geometryOf,
  planThrow,
  poseAt,
  slotOf,
  type Throw,
  type Vec3,
} from "./diceGeometry";
import type { DieShape, PlannedDie, RollPlan } from "./rollPlan";

export interface DiceCanvasProps {
  roll: { key: number; plan: RollPlan } | null;
  /** 그릴 수 없게 됐다: WebGL을 얻지 못했거나 맥락을 잃었다 */
  onLost: () => void;
}

const DIMMED_OPACITY = 0.32;
/** 주사위 하나가 차지하는 자리. 지름에 여유를 더한 것 */
const DIE_ROOM = 2.9;
const vector = (v: Vec3): Vector3 => new Vector3(v[0], v[1], v[2]);

/** 숫자를 그린 그림. 6과 9는 밑줄로 가린다 (WP-9) */
function numeralTexture(value: number): Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context !== null) {
    const text = String(value);
    context.fillStyle = DICE_COLORS.numeral;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `700 ${text.length > 1 ? 68 : 84}px system-ui, sans-serif`;
    context.fillText(text, size / 2, size / 2);
    if (value === 6 || value === 9) context.fillRect(size / 2 - 22, size - 24, 44, 7);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function bodyGeometry(shape: DieShape): BufferGeometry {
  const { vertices, faces } = geometryOf(shape);
  const positions: number[] = [];
  const normals: number[] = [];
  for (const face of faces) {
    // 볼록한 면을 부채꼴로 나눈다
    for (let index = 1; index < face.indices.length - 1; index += 1) {
      for (const corner of [face.indices[0], face.indices[index], face.indices[index + 1]]) {
        const point = vertices[corner as number] as Vec3;
        positions.push(point[0], point[1], point[2]);
        normals.push(face.normal[0], face.normal[1], face.normal[2]);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  return geometry;
}

interface Piece {
  die: PlannedDie;
  toss: Throw;
  group: Group;
  materials: Material[];
}

class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(32, 1, 0.1, 100);
  private readonly bodies = new Map<DieShape, BufferGeometry>();
  private readonly edges = new Map<DieShape, EdgesGeometry>();
  private readonly numerals = new Map<number, Texture>();
  private readonly plane = new PlaneGeometry(1, 1);
  private readonly owned: Material[] = [];
  private pieces: Piece[] = [];
  private frame = 0;
  private startedAt = 0;
  private durationMs = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const sun = new DirectionalLight(0xffffff, 2.2);
    sun.position.set(3, 10, 5);
    this.scene.add(new AmbientLight(0xffffff, 1.4), sun);
    this.resize();
  }

  resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.frameDice();
    this.draw();
  }

  /** 멈출 자리의 줄과 칸이 굴림판에 꽉 차게 물러나거나 다가선다 */
  private frameDice(): void {
    const count = Math.max(1, this.pieces.length);
    const last = slotOf(count - 1, count);
    const wide = Math.abs(slotOf(0, count)[0]) * 2 + DIE_ROOM;
    const deep = Math.abs(last[2]) * 2 + DIE_ROOM;
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const distance = Math.max(deep / (2 * half), wide / (2 * half * this.camera.aspect));
    // 거의 위에서 내려다본다. 조금 기울여 옆면이 보이게 한다
    this.camera.position.set(0, distance * 0.96, distance * 0.28);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  play(plan: RollPlan | null): void {
    cancelAnimationFrame(this.frame);
    this.clear();
    if (plan === null) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.pieces = plan.dice.map((die, index) => this.build(die, index, plan.dice.length));
    this.durationMs = plan.durationMs;
    this.frameDice();
    this.startedAt = performance.now();
    this.tick();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.clear();
    for (const geometry of this.bodies.values()) geometry.dispose();
    for (const geometry of this.edges.values()) geometry.dispose();
    for (const texture of this.numerals.values()) texture.dispose();
    this.plane.dispose();
    this.renderer.dispose();
  }

  private readonly tick = (): void => {
    const elapsed = performance.now() - this.startedAt;
    const settled = elapsed >= this.durationMs - HOLD_MS;
    for (const piece of this.pieces) {
      const pose = poseAt(piece.die.shape, piece.die.face, piece.toss, elapsed, this.durationMs);
      piece.group.position.set(pose.position[0], pose.position[1], pose.position[2]);
      piece.group.quaternion.set(
        pose.rotation[0],
        pose.rotation[1],
        pose.rotation[2],
        pose.rotation[3],
      );
      // 쓰지 않은 주사위는 멈춘 뒤에 흐려진다
      if (settled && piece.die.dimmed) {
        for (const material of piece.materials) material.opacity = DIMMED_OPACITY;
      }
    }
    this.draw();
    // 멈춘 뒤에는 그리지 않는다
    if (!settled) this.frame = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private clear(): void {
    for (const piece of this.pieces) this.scene.remove(piece.group);
    for (const material of this.owned) material.dispose();
    this.owned.length = 0;
    this.pieces = [];
  }

  private own<T extends Material>(material: T): T {
    this.owned.push(material);
    return material;
  }

  private build(die: PlannedDie, index: number, count: number): Piece {
    const group = new Group();
    const materials: Material[] = [];
    let body = this.bodies.get(die.shape);
    if (body === undefined) {
      body = bodyGeometry(die.shape);
      this.bodies.set(die.shape, body);
    }
    let edge = this.edges.get(die.shape);
    if (edge === undefined) {
      edge = new EdgesGeometry(body, 1);
      this.edges.set(die.shape, edge);
    }
    const face = this.own(
      new MeshStandardMaterial({
        color: DICE_COLORS.face,
        roughness: 0.6,
        metalness: 0,
        transparent: true,
      }),
    );
    const line = this.own(new LineBasicMaterial({ color: DICE_COLORS.edge, transparent: true }));
    materials.push(face, line);
    group.add(new Mesh(body, face), new LineSegments(edge, line));

    for (const label of geometryOf(die.shape).labels) {
      let texture = this.numerals.get(label.value);
      if (texture === undefined) {
        texture = numeralTexture(label.value);
        this.numerals.set(label.value, texture);
      }
      const material = this.own(
        new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
      );
      materials.push(material);
      const mark = new Mesh(this.plane, material);
      const right = cross(label.up, label.normal);
      mark.quaternion.copy(
        new Quaternion().setFromRotationMatrix(
          new Matrix4().makeBasis(vector(right), vector(label.up), vector(label.normal)),
        ),
      );
      mark.position.copy(vector(label.position)).addScaledVector(vector(label.normal), 0.004);
      mark.scale.setScalar(label.size);
      group.add(mark);
    }
    this.scene.add(group);
    return { die, toss: planThrow(index, count, Math.random), group, materials };
  }
}

export function DiceCanvas({ roll, onLost }: DiceCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const lost = useRef(onLost);
  useEffect(() => {
    lost.current = onLost;
  });

  useEffect(() => {
    const element = canvas.current;
    if (element === null) return;
    let created: Stage;
    try {
      created = new Stage(element);
    } catch {
      lost.current();
      return;
    }
    stage.current = created;
    const onContextLost = (): void => {
      lost.current();
    };
    element.addEventListener("webglcontextlost", onContextLost);
    const observer = new ResizeObserver(() => {
      created.resize();
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      element.removeEventListener("webglcontextlost", onContextLost);
      created.dispose();
      stage.current = null;
    };
  }, []);

  const key = roll?.key ?? null;
  const plan = roll?.plan ?? null;
  useEffect(() => {
    stage.current?.play(plan);
    // 같은 계획이 이어 와도 굴림마다 새로 굴린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <canvas ref={canvas} className="block h-full w-full" />;
}

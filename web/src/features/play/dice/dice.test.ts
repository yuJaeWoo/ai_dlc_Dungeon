import { describe, expect, it } from "vitest";
import type { PublicRoll } from "@aidlc-dungeon/shared";
import { damageRoll, npcRoll, testRoll } from "@/test/fixtures";
import {
  HOLD_MS,
  cross,
  dot,
  faceUp,
  facesOf,
  geometryOf,
  length,
  planThrow,
  poseAt,
  restingRotation,
  rotate,
  slotOf,
  sub,
  type Vec3,
} from "./diceGeometry";
import { MAX_DICE, fitsBudget, planRoll, type DieShape } from "./rollPlan";

const SHAPES: [DieShape, number][] = [
  ["d4", 4],
  ["d6", 6],
  ["d8", 8],
  ["d10", 10],
  ["d12", 12],
  ["d20", 20],
];

/** 정해진 수를 차례로 내는 가짜 난수 */
const sequence = (seed: number): (() => number) => {
  let value = seed;
  return () => {
    value = (value * 9301 + 49297) % 233280;
    return value / 233280;
  };
};

describe("굴림의 계획 (WP-8)", () => {
  it("유리함 판정은 d20 둘을 굴리고 쓰지 않은 것을 흐리게 한다", () => {
    expect(planRoll(testRoll)).toEqual({
      dice: [
        { shape: "d20", face: 7, dimmed: true },
        { shape: "d20", face: 15, dimmed: false },
      ],
      durationMs: 1500,
      caption: "민첩 (곡예) 판정",
    });
  });

  it("같은 눈이 둘이면 하나만 또렷하다", () => {
    const plan = planRoll({
      kind: "test",
      label: "판정",
      actor: "character",
      actorName: null,
      mode: "disadvantage",
      dice: [9, 9],
      kept: 9,
      modifier: 0,
      total: 9,
      outcome: "failure",
    });
    expect(plan?.dice.map((die) => die.dimmed)).toEqual([false, true]);
  });

  it("보통 판정은 d20 하나다. NPC의 굴림도 같다 (W-ROLL-9)", () => {
    expect(planRoll(npcRoll)?.dice).toEqual([{ shape: "d20", face: 12, dimmed: false }]);
    expect(planRoll(npcRoll)?.caption).toBe("늑대 · 공격");
  });

  it("양의 굴림은 서버가 준 면 수의 주사위를 1초 동안 굴린다", () => {
    expect(planRoll(damageRoll)).toEqual({
      dice: [
        { shape: "d8", face: 5, dimmed: false },
        { shape: "d8", face: 3, dimmed: false },
      ],
      durationMs: 1000,
      caption: "피해",
    });
  });

  it("면 수가 없거나, 눈이 모양에 맞지 않거나, 주사위가 너무 많으면 연출하지 않는다", () => {
    // 면 수가 없던 때에 저장된 굴림
    const legacy: PublicRoll = {
      kind: "amount",
      purpose: "damage",
      dice: [5, 3],
      modifier: 2,
      total: 10,
      critical: true,
    };
    expect(planRoll(legacy)).toBeNull();
    expect(planRoll({ ...damageRoll, dice: [9] })).toBeNull();
    expect(planRoll({ ...damageRoll, dice: [0] })).toBeNull();
    expect(planRoll({ ...damageRoll, dice: [] })).toBeNull();
    expect(planRoll({ ...damageRoll, dice: new Array<number>(MAX_DICE + 1).fill(1) })).toBeNull();
  });

  it("한 턴의 연출이 6초를 넘지 않는지 본다 (W-ROLL-4)", () => {
    const plan = planRoll(testRoll);
    if (plan === null) throw new Error("계획이 없다");
    expect(fitsBudget(4500, plan)).toBe(true);
    expect(fitsBudget(4501, plan)).toBe(false);
  });
});

describe("주사위의 기하 (WP-8)", () => {
  it.each(SHAPES)("%s: 꼭짓점이 모두 반지름 1의 공 위에 있고 면의 수가 맞다", (shape, count) => {
    const geometry = geometryOf(shape);
    const distances = geometry.vertices.map(length);
    expect(Math.max(...distances)).toBeCloseTo(1, 6);
    expect(geometry.faces).toHaveLength(shape === "d4" ? 4 : count);
    expect(facesOf(shape)).toEqual(Array.from({ length: count }, (_, index) => index + 1));
    expect(geometryOf(shape)).toBe(geometry);
  });

  it.each(SHAPES)("%s: 면마다 꼭짓점이 한 평면에 있고 밖을 향해 시계 반대 방향이다", (shape) => {
    const geometry = geometryOf(shape);
    const corners = { d4: 3, d6: 4, d8: 3, d10: 4, d12: 5, d20: 3 }[shape];
    for (const face of geometry.faces) {
      expect(face.indices).toHaveLength(corners);
      expect(dot(face.normal, face.center)).toBeGreaterThan(0);
      const points = face.indices.map((index) => geometry.vertices[index] as Vec3);
      for (const point of points)
        expect(dot(sub(point, face.center), face.normal)).toBeCloseTo(0, 6);
      points.forEach((point, index) => {
        const next = points[(index + 1) % points.length] as Vec3;
        const turn = cross(sub(point, face.center), sub(next, face.center));
        expect(dot(turn, face.normal)).toBeGreaterThan(0);
      });
    }
  });

  it.each(SHAPES)("%s: 마주 보는 눈의 합이 같다", (shape, count) => {
    if (shape === "d4") return;
    const geometry = geometryOf(shape);
    for (const [value, top] of geometry.tops) {
      const opposite = [...geometry.tops].find(
        ([, other]) => dot(other.direction, top.direction) < -0.999,
      );
      expect(opposite?.[0]).toBe(count + 1 - value);
    }
  });

  it.each(SHAPES)("%s: 글자는 면 위에 있고 면 안에 든다", (shape, count) => {
    const geometry = geometryOf(shape);
    expect(geometry.labels).toHaveLength(shape === "d4" ? 12 : count);
    for (const label of geometry.labels) {
      expect(label.size).toBeGreaterThan(0.1);
      expect(dot(label.up, label.normal)).toBeCloseTo(0, 6);
      expect(length(label.up)).toBeCloseTo(1, 6);
      expect(label.value).toBeGreaterThanOrEqual(1);
      expect(label.value).toBeLessThanOrEqual(count);
    }
  });

  it("d10의 0은 10으로 적는다", () => {
    const values = geometryOf("d10").labels.map((label) => label.value);
    expect(values).toContain(10);
    expect(values).not.toContain(0);
  });

  it("d4는 면마다 세 꼭짓점의 눈을 적는다", () => {
    const geometry = geometryOf("d4");
    for (const face of geometry.faces) {
      const onFace = geometry.labels.filter((label) => dot(label.normal, face.normal) > 0.999);
      expect(onFace.map((label) => label.value).sort()).toEqual(
        face.indices.map((index) => index + 1).sort(),
      );
    }
  });
});

describe("이 눈이 위 (WP-8)", () => {
  const cases = SHAPES.flatMap(([shape, count]) =>
    Array.from({ length: count }, (_, index): [DieShape, number] => [shape, index + 1]),
  );

  it.each(cases)("%s의 %i", (shape, face) => {
    const rotation = restingRotation(shape, face);
    const top = geometryOf(shape).tops.get(face);
    if (top === undefined) throw new Error("눈이 없다");
    const direction = rotate(top.direction, rotation);
    expect(direction[0]).toBeCloseTo(0, 6);
    expect(direction[1]).toBeCloseTo(1, 6);
    expect(direction[2]).toBeCloseTo(0, 6);
    expect(faceUp(shape, rotation)).toBe(face);
    // 글자가 화면에서 바로 선다
    const up = rotate(top.up, rotation);
    expect(up[2]).toBeCloseTo(-1, 6);
  });

  it("d4는 그 눈의 꼭짓점이 가장 높고, 보이는 세 면에 그 눈이 꼭대기 쪽으로 적혀 있다", () => {
    const geometry = geometryOf("d4");
    for (const face of [1, 2, 3, 4]) {
      const rotation = restingRotation("d4", face);
      const heights = geometry.vertices.map((vertex) => rotate(vertex, rotation)[1]);
      expect(heights.indexOf(Math.max(...heights))).toBe(face - 1);
      const facingUp = geometry.labels.filter(
        (label) => label.value === face && rotate(label.normal, rotation)[1] > 0,
      );
      expect(facingUp).toHaveLength(3);
      for (const label of facingUp) expect(rotate(label.up, rotation)[1]).toBeGreaterThan(0);
    }
  });

  it("없는 눈은 거절한다", () => {
    expect(() => restingRotation("d6", 7)).toThrow(RangeError);
  });
});

describe("움직임 (WP-9)", () => {
  it("멈출 자리는 가운데에 맞춰 줄을 선다", () => {
    expect(slotOf(0, 1)).toEqual([0, 0, 0]);
    expect(slotOf(0, 2)[0]).toBeCloseTo(-slotOf(1, 2)[0]);
    const many = Array.from({ length: 6 }, (_, index) => slotOf(index, 6));
    expect(new Set(many.map((slot) => slot[2])).size).toBe(2);
    expect(new Set(many.map((slot) => slot.join(","))).size).toBe(6);
  });

  it("끝 시각에는 끝 자세이고, 머무는 동안에도 그대로다", () => {
    for (const [shape, count] of SHAPES) {
      const toss = planThrow(0, 2, sequence(count));
      for (const elapsed of [1500 - HOLD_MS, 1500, 9999]) {
        const pose = poseAt(shape, count, toss, elapsed, 1500);
        expect(pose.position).toEqual(toss.slot);
        expect(pose.rotation).toEqual(restingRotation(shape, count));
        expect(faceUp(shape, pose.rotation)).toBe(count);
      }
    }
  });

  it("처음에는 바깥에서 들어오고 판 아래로 내려가지 않는다", () => {
    const toss = planThrow(1, 3, sequence(7));
    const first = poseAt("d20", 20, toss, 0, 1500);
    expect(first.position[0]).toBeCloseTo(toss.from[0]);
    expect(Math.abs(toss.from[0] - toss.slot[0])).toBeGreaterThanOrEqual(5);
    for (let elapsed = 0; elapsed <= 1500; elapsed += 50) {
      const pose = poseAt("d20", 20, toss, elapsed, 1500);
      expect(pose.position[1]).toBeGreaterThanOrEqual(0);
      expect(
        length([pose.rotation[0], pose.rotation[1], pose.rotation[2]]) ** 2 + pose.rotation[3] ** 2,
      ).toBeCloseTo(1, 6);
    }
    expect(poseAt("d20", 20, toss, -100, 1500).position).toEqual(first.position);
  });

  it("같은 난수면 같은 던지기다. 그리기와 시계에 기대지 않는다", () => {
    expect(planThrow(0, 1, sequence(3))).toEqual(planThrow(0, 1, sequence(3)));
    expect(planThrow(0, 1, () => 0.5).axis).toEqual([1, 0, 0]);
  });
});

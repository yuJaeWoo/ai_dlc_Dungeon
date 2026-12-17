// 스키마의 기본 조각. 모든 객체 스키마는 엄격 모드로 쓴다 (CORE-NFR-7).
import {
  ABILITY_IDS,
  ADVANTAGE_MODES,
  ATTITUDES,
  RECOVERY_KINDS,
  SKILL_IDS,
} from "@aidlc-dungeon/shared";
import { z } from "zod";

export const abilityIdSchema = z.enum(ABILITY_IDS);
export const skillIdSchema = z.enum(SKILL_IDS);
export const attitudeSchema = z.enum(ATTITUDES);
export const advantageModeSchema = z.enum(ADVANTAGE_MODES);
export const recoveryKindSchema = z.enum(RECOVERY_KINDS);

export const difficultyTierSchema = z.union([
  z.literal(5),
  z.literal(10),
  z.literal(15),
  z.literal(20),
  z.literal(25),
  z.literal(30),
]);

export const hitDieSchema = z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]);

/** 식별자. 길이만 묶는다 */
export const idSchema = z.string().min(1).max(64);

export const intSchema = z.number().int().min(-1_000_000).max(1_000_000);

export const flagValueSchema = z.union([z.boolean(), intSchema, z.string().max(200)]);

/** 두 타입이 서로 대입 가능한지 컴파일 시점에 확인한다 (CORE-NFR-20). */
export type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
export type Assert<T extends true> = T;

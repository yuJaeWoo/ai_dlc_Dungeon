import { createHash, randomBytes, randomUUID } from "node:crypto";

/** 식별자와 비밀 값의 원천. 테스트는 차례로 나오는 값을 넣는다. */
export interface IdGenerator {
  /** 행의 식별자 */
  id(): string;
  /** 추측할 수 없는 값. 쿠키와 잠금에 쓴다 */
  secret(): string;
}

export const ID_GENERATOR = Symbol("ID_GENERATOR");

export const cryptoIds: IdGenerator = {
  id: () => randomUUID(),
  secret: () => randomBytes(32).toString("base64url"),
};

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

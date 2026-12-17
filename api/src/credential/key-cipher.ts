// API 키의 암호화 (AP-16).
//
// 저장하는 모양: base64( 버전(1) | IV(12) | 암호문 | 인증 태그(16) ).
// 사용자 id를 추가 인증 데이터로 묶는다. 다른 사용자의 행으로 옮긴 암호문은 풀리지 않는다.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export class KeyCipherError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KeyCipherError";
  }
}

export class KeyCipher {
  constructor(private readonly key: Buffer | null) {}

  get available(): boolean {
    return this.key !== null;
  }

  private requireKey(): Buffer {
    if (this.key === null) throw new KeyCipherError("암호화 키가 설정되지 않았다.");
    return this.key;
  }

  encrypt(plain: string, userId: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.requireKey(), iv);
    cipher.setAAD(Buffer.from(userId, "utf8"));
    const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return Buffer.concat([Buffer.from([VERSION]), iv, body, cipher.getAuthTag()]).toString(
      "base64",
    );
  }

  /** 풀지 못하면 KeyCipherError를 던진다. 메시지에 값은 들어가지 않는다. */
  decrypt(stored: string, userId: string): string {
    const raw = Buffer.from(stored, "base64");
    if (raw.length < 1 + IV_BYTES + TAG_BYTES || raw[0] !== VERSION) {
      throw new KeyCipherError("저장된 키의 모양을 알 수 없다.");
    }
    const iv = raw.subarray(1, 1 + IV_BYTES);
    const tag = raw.subarray(raw.length - TAG_BYTES);
    const body = raw.subarray(1 + IV_BYTES, raw.length - TAG_BYTES);
    try {
      const decipher = createDecipheriv("aes-256-gcm", this.requireKey(), iv);
      decipher.setAAD(Buffer.from(userId, "utf8"));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    } catch (error) {
      if (error instanceof KeyCipherError) throw error;
      throw new KeyCipherError("저장된 키를 풀지 못했다.");
    }
  }
}

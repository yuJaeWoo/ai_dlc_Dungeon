// 구조화된 로그 (AP-22). 요청과 응답의 본문은 찍지 않고, 비밀이 들 수 있는 필드는 가린다.

import { pino, type DestinationStream, type Logger } from "pino";

import type { AppConfig } from "../config/config.js";

export const APP_LOGGER = Symbol("APP_LOGGER");
export type AppLogger = Logger;

/** 가릴 자리. 이름에 key, secret, token, authorization, cookie가 든 필드다 */
export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-api-key"]',
  'res.headers["set-cookie"]',
  "apiKey",
  "*.apiKey",
  "token",
  "*.token",
  "secret",
  "*.secret",
  "authorization",
  "*.authorization",
  "cookie",
  "*.cookie",
  "lockToken",
  "*.lockToken",
];

export function createLogger(config: AppConfig, destination?: DestinationStream): Logger {
  return pino(
    {
      level: config.logLevel,
      redact: { paths: REDACT_PATHS, censor: "[가림]" },
      // 오류는 종류와 메시지만 찍는다. 스택과 SDK가 붙인 요청 정보는 찍지 않는다
      serializers: {
        err: (error: unknown) =>
          error instanceof Error
            ? { type: error.name, message: error.message }
            : { type: "unknown" },
      },
    },
    destination,
  );
}

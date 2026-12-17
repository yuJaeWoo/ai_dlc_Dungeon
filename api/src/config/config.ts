// 설정. 환경 변수는 여기서만 읽는다 (AP-21).
//
// 시작할 때 한 번 읽어 검사하고 얼린 값 하나로 만든다. 다른 코드는 이 값을 주입받아 쓴다.
// 오류 메시지에는 변수의 이름과 틀린 이유만 담는다. 값은 담지 않는다.

import { z } from "zod";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const optionalText = z
  .string()
  .optional()
  .transform((value) => (value === undefined || value.trim() === "" ? undefined : value.trim()));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: z.string().min(1).default("file:./data/dev.db"),
  CONTENT_DIR: z.string().min(1).default("../content"),
  APP_ORIGIN: z.url().default("http://localhost:3000"),
  SESSION_COOKIE_NAME: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .default("aidlc_session"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  CREDENTIAL_ENCRYPTION_KEY: optionalText,
  KAKAO_CLIENT_ID: optionalText,
  KAKAO_CLIENT_SECRET: optionalText,
  LLM_ADJUDICATOR_MODEL: z.string().min(1).default("claude-opus-5-5"),
  LLM_NARRATOR_MODEL: z.string().min(1).default("claude-sonnet-5-5"),
  DEV_FIXED_USER: flag,
  DEV_ENV_API_KEY: flag,
  DEV_FAKE_LLM: flag,
  DEV_FAKE_LLM_DELAY_MS: z.coerce.number().int().min(0).max(5000).default(150),
  ANTHROPIC_API_KEY: optionalText,
});

export interface AppConfig {
  readonly env: "development" | "test" | "production";
  readonly port: number;
  readonly logLevel: string;
  readonly databaseUrl: string;
  readonly contentDir: string;
  /** 이 서비스의 출처. 출처 검사와 로그인 뒤 돌아갈 주소에 쓴다 */
  readonly appOrigin: string;
  readonly cookie: { readonly name: string; readonly secure: boolean; readonly maxAgeMs: number };
  readonly trustProxyHops: number;
  /** 방문자의 키를 암호화하는 키. 없으면 키 등록을 받지 않는다 */
  readonly encryptionKey: Buffer | null;
  readonly kakao: { readonly clientId: string; readonly clientSecret: string } | null;
  readonly llm: {
    readonly adjudicatorModel: string;
    readonly narratorModel: string;
    readonly adjudicatorMaxTokens: number;
    readonly narratorMaxTokens: number;
    readonly timeoutMs: number;
    readonly maxRetries: number;
  };
  readonly history: {
    /** 지난 턴을 묶는 단위 (AP-13) */
    readonly blockSize: number;
    /** 지난 턴의 분량 기준. 글자 수로 어림한다 */
    readonly budgetChars: number;
  };
  readonly turnLockMs: number;
  readonly shutdownGraceMs: number;
  /** 개발용 고정 사용자. 운영 환경에서는 켤 수 없다 */
  readonly devFixedUser: boolean;
  /** 환경 변수의 키. 켜지 않았으면 null */
  readonly envApiKey: string | null;
  /** 대본을 따르는 가짜 LLM. 운영 환경에서는 켤 수 없다. 꺼져 있으면 null */
  readonly fakeLlm: { readonly chunkDelayMs: number } | null;
}

export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`설정이 올바르지 않다:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
    this.name = "ConfigError";
  }
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/** 환경 변수의 모음을 읽어 설정을 만든다. 틀린 곳을 모두 모아 한 번에 알린다. */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map((issue) => `${issue.path.join(".")}: 값이 올바르지 않다`),
    );
  }
  const values = parsed.data;
  const production = values.NODE_ENV === "production";
  const problems: string[] = [];

  let encryptionKey: Buffer | null = null;
  if (values.CREDENTIAL_ENCRYPTION_KEY !== undefined) {
    const decoded = Buffer.from(values.CREDENTIAL_ENCRYPTION_KEY, "base64");
    if (decoded.length === 32) encryptionKey = decoded;
    else problems.push("CREDENTIAL_ENCRYPTION_KEY: base64로 쓴 32바이트여야 한다");
  } else if (production) {
    problems.push("CREDENTIAL_ENCRYPTION_KEY: 운영 환경에서는 반드시 있어야 한다");
  }

  let kakao: AppConfig["kakao"] = null;
  if (values.KAKAO_CLIENT_ID !== undefined && values.KAKAO_CLIENT_SECRET !== undefined) {
    kakao = { clientId: values.KAKAO_CLIENT_ID, clientSecret: values.KAKAO_CLIENT_SECRET };
  } else if (values.KAKAO_CLIENT_ID !== undefined || values.KAKAO_CLIENT_SECRET !== undefined) {
    problems.push("KAKAO_CLIENT_ID, KAKAO_CLIENT_SECRET: 둘 다 있거나 둘 다 없어야 한다");
  } else if (production) {
    problems.push("KAKAO_CLIENT_ID, KAKAO_CLIENT_SECRET: 운영 환경에서는 반드시 있어야 한다");
  }

  // 운영 환경의 금지 조합 (A-AUTH-5, A-CRED-2)
  if (production && values.DEV_FIXED_USER) {
    problems.push("DEV_FIXED_USER: 운영 환경에서는 켤 수 없다");
  }
  if (production && values.DEV_ENV_API_KEY) {
    problems.push("DEV_ENV_API_KEY: 운영 환경에서는 켤 수 없다");
  }
  if (production && values.DEV_FAKE_LLM) {
    problems.push("DEV_FAKE_LLM: 운영 환경에서는 켤 수 없다");
  }
  if (production && !values.APP_ORIGIN.startsWith("https://")) {
    problems.push("APP_ORIGIN: 운영 환경에서는 https여야 한다");
  }
  if (values.DEV_ENV_API_KEY && values.ANTHROPIC_API_KEY === undefined) {
    problems.push("ANTHROPIC_API_KEY: DEV_ENV_API_KEY를 켰으면 있어야 한다");
  }
  if (problems.length > 0) throw new ConfigError(problems);

  const config: AppConfig = {
    env: values.NODE_ENV,
    port: values.PORT,
    logLevel: values.NODE_ENV === "test" ? "silent" : values.LOG_LEVEL,
    databaseUrl: values.DATABASE_URL,
    contentDir: values.CONTENT_DIR,
    appOrigin: new URL(values.APP_ORIGIN).origin,
    cookie: Object.freeze({
      name: values.SESSION_COOKIE_NAME,
      secure: production,
      maxAgeMs: SEVEN_DAYS_MS,
    }),
    trustProxyHops: values.TRUST_PROXY_HOPS,
    encryptionKey,
    kakao: kakao === null ? null : Object.freeze(kakao),
    llm: Object.freeze({
      adjudicatorModel: values.LLM_ADJUDICATOR_MODEL,
      narratorModel: values.LLM_NARRATOR_MODEL,
      adjudicatorMaxTokens: 8000,
      narratorMaxTokens: 2000,
      timeoutMs: 90_000,
      maxRetries: 2,
    }),
    history: Object.freeze({ blockSize: 10, budgetChars: 30_000 }),
    turnLockMs: 3 * 60 * 1000,
    shutdownGraceMs: 30_000,
    devFixedUser: values.DEV_FIXED_USER,
    // 켜지 않았으면 환경에 값이 있어도 읽지 않는다 (A-CRED-2)
    envApiKey: values.DEV_ENV_API_KEY ? (values.ANTHROPIC_API_KEY ?? null) : null,
    fakeLlm: values.DEV_FAKE_LLM
      ? Object.freeze({ chunkDelayMs: values.DEV_FAKE_LLM_DELAY_MS })
      : null,
  };
  return Object.freeze(config);
}

/** 프로세스의 환경 변수에서 설정을 만든다. main.ts만 부른다. */
export function loadConfigFromProcess(): AppConfig {
  return loadConfig(process.env);
}

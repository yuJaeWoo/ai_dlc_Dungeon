// 통합 테스트용 앱. 임시 SQLite 파일, 가짜 LLM, 정해 둔 주사위로 실제 앱을 띄운다.

import "reflect-metadata";

import type { Server } from "node:http";

import { createCryptoDice, createFixedDice } from "@aidlc-dungeon/engine";
import type {
  CharacterDetail,
  CharacterInput,
  SessionDetail,
  TurnEvent,
} from "@aidlc-dungeon/shared";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { AppModule } from "../../src/app.module.js";
import { configureApp } from "../../src/app.setup.js";
import { KAKAO_CLIENT, type KakaoClient } from "../../src/auth/kakao.client.js";
import { CLOCK, type Clock } from "../../src/common/clock.js";
import { DICE_FACTORY, type DiceFactory } from "../../src/common/dice.js";
import { APP_LOGGER, createLogger } from "../../src/common/logger.js";
import type { AppConfig } from "../../src/config/config.js";
import { LLM_CLIENT, type LlmClient } from "../../src/llm/llm-client.js";
import { PrismaService } from "../../src/persistence/prisma.service.js";
import { FakeLlmClient } from "../fakes/fake-llm-client.js";
import { testConfig } from "./config.js";
import { applyMigrations, tempDatabaseUrl } from "./db.js";
import { fighterInput } from "./game.js";

export const ORIGIN = "http://localhost:5173";

export interface TurnResponse {
  status: number;
  events: TurnEvent[];
  /** 이벤트가 아닌 응답이면 그 본문 */
  body: unknown;
}

export function parseEvents(text: string): TurnEvent[] {
  return text
    .split("\n\n")
    .map((block) => block.split("\n").find((line) => line.startsWith("data: ")))
    .filter((line): line is string => line !== undefined)
    .map((line) => JSON.parse(line.slice("data: ".length)) as TurnEvent);
}

export class ManualClock implements Clock {
  private offsetMs = 0;
  now(): Date {
    return new Date(Date.now() + this.offsetMs);
  }
  advance(ms: number): void {
    this.offsetMs += ms;
  }
}

export interface TestAppOptions {
  env?: Record<string, string>;
  kakao?: KakaoClient;
  /** 가짜 LLM 대신 쓸 구현. 대본 가짜(DEV_FAKE_LLM)를 확인할 때 쓴다 */
  llm?: LlmClient;
  /** 이미 떠 있는 앱의 데이터베이스를 같이 쓴다. 서버를 다시 띄운 상황을 만들 때 쓴다 */
  sameDatabaseAs?: TestApp;
}

export class TestApp {
  private nextDice: number[] | null = null;
  /** 가짜 LLM을 다른 구현으로 바꿔 띄웠다. 응답을 줄 세우지 않는다 */
  private scripted = false;

  private constructor(
    readonly app: NestExpressApplication,
    readonly config: AppConfig,
    readonly llm: FakeLlmClient,
    readonly logs: string[],
    readonly clock: ManualClock,
    private readonly removeDb: () => void,
  ) {}

  static async create(options: TestAppOptions = {}): Promise<TestApp> {
    const shared = options.sameDatabaseAs;
    const file =
      shared === undefined
        ? tempDatabaseUrl()
        : { url: shared.config.databaseUrl, remove: () => undefined };
    const config = testConfig({
      DATABASE_URL: file.url,
      DEV_FIXED_USER: "true",
      DEV_ENV_API_KEY: "true",
      ANTHROPIC_API_KEY: "test-env-key-0000000000",
      ...options.env,
    });
    // 스키마는 앱이 뜨기 전에 있어야 한다. 콘텐츠 묶음이 시작할 때 저장된다
    if (shared === undefined) {
      const setup = new PrismaService(config);
      await setup.onModuleInit();
      await applyMigrations(setup);
      await setup.$disconnect();
    }

    const llm = new FakeLlmClient();
    const holder: { self: TestApp | null } = { self: null };
    const logs: string[] = [];
    const clock = new ManualClock();
    const dice: DiceFactory = () => {
      const values = holder.self?.nextDice ?? null;
      if (holder.self !== null) holder.self.nextDice = null;
      return values === null ? createCryptoDice() : createFixedDice(values);
    };

    const builder = Test.createTestingModule({ imports: [AppModule.forRoot(config)] })
      .overrideProvider(LLM_CLIENT)
      .useValue(options.llm ?? llm)
      .overrideProvider(DICE_FACTORY)
      .useValue(dice)
      .overrideProvider(CLOCK)
      .useValue(clock)
      .overrideProvider(APP_LOGGER)
      .useValue(
        createLogger(
          { ...config, logLevel: "info" },
          { write: (line: string) => void logs.push(line) },
        ),
      );
    if (options.kakao !== undefined) builder.overrideProvider(KAKAO_CLIENT).useValue(options.kakao);
    const moduleRef = await builder.compile();

    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- NestJS가 옵션을 클래스로 선언했다
    const app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      logger: false,
    });
    configureApp(app, config);
    await app.init();
    const self = new TestApp(app, config, llm, logs, clock, () => {
      file.remove();
    });
    self.scripted = options.llm !== undefined;
    holder.self = self;
    return self;
  }

  get server(): Server {
    return this.app.getHttpServer();
  }

  get prisma(): PrismaService {
    return this.app.get(PrismaService);
  }

  /** 다음 턴의 주사위 눈을 정한다. 정하지 않은 턴은 실제 주사위를 쓴다. */
  setDice(values: number[]): void {
    this.nextDice = values;
  }

  get(path: string, cookie?: string): request.Test {
    const call = request(this.server).get(`/api${path}`);
    return cookie === undefined ? call : call.set("Cookie", cookie);
  }

  send(
    method: "post" | "put" | "delete",
    path: string,
    body?: unknown,
    cookie?: string,
  ): request.Test {
    let call = request(this.server)[method](`/api${path}`).set("Origin", ORIGIN);
    if (cookie !== undefined) call = call.set("Cookie", cookie);
    return body === undefined ? call : call.send(body as object);
  }

  async turn(path: string, body?: unknown, cookie?: string): Promise<TurnResponse> {
    const response = await this.send("post", path, body, cookie);
    const isStream = (response.headers["content-type"] ?? "").startsWith("text/event-stream");
    return {
      status: response.status,
      events: isStream ? parseEvents(response.text) : [],
      body: isStream ? null : (response.body as unknown),
    };
  }

  act(sessionId: string, text: string, cookie?: string): Promise<TurnResponse> {
    return this.turn(`/sessions/${sessionId}/turns`, { text }, cookie);
  }

  async createCharacter(
    input: CharacterInput = fighterInput(),
    cookie?: string,
  ): Promise<CharacterDetail> {
    const response = await this.send("post", "/characters", input, cookie);
    if (response.status !== 201) throw new Error(`캐릭터를 만들지 못했다: ${response.text}`);
    return response.body as CharacterDetail;
  }

  /** 첫 장면의 서술을 준비하고 모험을 시작한다. */
  async startSession(characterId: string, cookie?: string): Promise<SessionDetail> {
    if (!this.scripted) this.llm.say("방앗간 앞에 선다.");
    const response = await this.send(
      "post",
      "/sessions",
      { characterId, scenarioId: "abandoned_mill" },
      cookie,
    );
    if (response.status !== 201) throw new Error(`모험을 시작하지 못했다: ${response.text}`);
    return response.body as SessionDetail;
  }

  async openSession(sessionId: string, cookie?: string): Promise<SessionDetail> {
    return (await this.get(`/sessions/${sessionId}`, cookie)).body as SessionDetail;
  }

  /** 지금까지의 로그를 한 덩어리로. 비밀이 새지 않았는지 볼 때 쓴다 */
  get logText(): string {
    return this.logs.join("");
  }

  logLines(event: string): Record<string, unknown>[] {
    return this.logs
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter((line) => line["event"] === event);
  }

  async close(): Promise<void> {
    await this.app.close();
    this.removeDb();
  }
}

export function eventTypes(events: readonly TurnEvent[]): string[] {
  return events.map((event) => (event.type === "stage" ? `stage:${event.stage}` : event.type));
}

/** 조건이 참이 될 때까지 기다린다. */
export async function until(
  condition: () => boolean | Promise<boolean>,
  timeoutMs = 3000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error("기다리던 일이 일어나지 않았다.");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** 손으로 여는 문. 가짜 LLM의 서술을 중간에 세워 둘 때 쓴다 */
export function gate(): { promise: Promise<void>; open(): void } {
  let open = (): void => undefined;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { ScenarioSummary } from "@aidlc-dungeon/shared";
import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { parse as parseYaml } from "yaml";

import { CLOCK, type Clock } from "../common/clock.js";
import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { ContentVersionRepository } from "../persistence/content-version.repository.js";
import { buildBundle, type ContentBundle } from "./bundle.js";

export class ContentError extends Error {
  constructor(file: string, problems: readonly string[]) {
    super(`콘텐츠를 읽지 못했다 (${file}):\n${problems.map((p) => `- ${p}`).join("\n")}`);
    this.name = "ContentError";
  }
}

/** 메모리에 두는 묶음의 수. 묶음은 바뀌지 않으므로 무효로 만들 일이 없다 */
const CACHE_SIZE = 8;

@Injectable()
export class ContentStore implements OnModuleInit {
  /** 파일에서 읽은 가장 최근의 묶음. 시나리오 id로 찾는다 */
  private readonly latestByScenario = new Map<string, ContentBundle>();
  private readonly cache = new Map<string, ContentBundle | null>();

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(ContentVersionRepository) private readonly versions: ContentVersionRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** 서버가 시작할 때 파일을 읽어 검사하고 묶음을 저장한다. 실패하면 서버는 시작하지 않는다 (A-CONTENT-1). */
  async onModuleInit(): Promise<void> {
    const root = resolve(this.config.contentDir);
    const ruleText = await readFile(join(root, "rules", "rule-text.md"), "utf8");
    const rulesData = this.yaml(
      await readFile(join(root, "rules", "rules-data.yaml"), "utf8"),
      "rules-data.yaml",
    );
    const scenarioDir = join(root, "scenarios");
    const files = (await readdir(scenarioDir)).filter((name) => name.endsWith(".yaml")).sort();
    if (files.length === 0) throw new ContentError(scenarioDir, ["시나리오 파일이 없다"]);

    for (const name of files) {
      const scenario = this.yaml(await readFile(join(scenarioDir, name), "utf8"), name);
      const built = buildBundle({ ruleText, rulesData, scenario });
      if (!built.ok) throw new ContentError(name, built.problems);
      const bundle = built.value;
      if (this.latestByScenario.has(bundle.scenarioFile.id)) {
        throw new ContentError(name, [`시나리오 id가 겹친다: ${bundle.scenarioFile.id}`]);
      }
      await this.versions.saveIfAbsent(
        {
          id: bundle.id,
          scenarioId: bundle.scenarioFile.id,
          scenarioTitle: bundle.scenarioFile.title,
          ...bundle.source,
        },
        this.clock.now(),
      );
      this.latestByScenario.set(bundle.scenarioFile.id, bundle);
      this.remember(bundle.id, bundle);
    }
  }

  private yaml(text: string, file: string): unknown {
    try {
      return parseYaml(text) as unknown;
    } catch (error) {
      throw new ContentError(file, [error instanceof Error ? error.message : "YAML을 읽지 못했다"]);
    }
  }

  private remember(id: string, bundle: ContentBundle | null): void {
    this.cache.delete(id);
    this.cache.set(id, bundle);
    const oldest = this.cache.keys().next();
    if (this.cache.size > CACHE_SIZE && oldest.done !== true) this.cache.delete(oldest.value);
  }

  get loaded(): boolean {
    return this.latestByScenario.size > 0;
  }

  scenarios(): ScenarioSummary[] {
    return [...this.latestByScenario.values()].map((bundle) => ({
      id: bundle.scenarioFile.id,
      title: bundle.scenarioFile.title,
      summary: bundle.scenarioFile.summary,
      estimatedMinutes: bundle.scenarioFile.estimatedMinutes,
    }));
  }

  /** 새 세션이 쓰는 묶음. 언제나 가장 최근의 것이다 (A-CONTENT-7). */
  latest(scenarioId: string): ContentBundle | null {
    return this.latestByScenario.get(scenarioId) ?? null;
  }

  /** 캐릭터를 만들 때 쓰는 룰. 가장 최근의 룰 데이터다 (A-CHR-2). */
  currentRules(): ContentBundle {
    const first = this.latestByScenario.values().next();
    if (first.done === true) throw new Error("콘텐츠를 아직 읽지 않았다.");
    return first.value;
  }

  /**
   * 세션이 시작할 때 기록한 묶음을 찾는다.
   * 저장된 묶음도 다시 검사한다. 통과하지 못하면 null이고, 그 세션은 읽을 수만 있다 (A-CONTENT-9).
   */
  async get(id: string): Promise<ContentBundle | null> {
    const cached = this.cache.get(id);
    if (cached !== undefined) return cached;
    const record = await this.versions.find(id);
    if (record === null) return null;
    const built = buildBundle({
      ruleText: record.ruleText,
      rulesData: record.rulesData,
      scenario: record.scenario,
    });
    const bundle = built.ok ? built.value : null;
    this.remember(id, bundle);
    return bundle;
  }
}

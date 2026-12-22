import { Inject, Injectable } from "@nestjs/common";

import { PrismaService, toJson } from "./prisma.service.js";
import type { ContentVersionRecord } from "./records.js";

@Injectable()
export class ContentVersionRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** 묶음을 넣는다. 이미 있으면 그대로 둔다. 저장된 묶음은 고치지 않는다 (A-CONTENT-5). */
  async saveIfAbsent(
    record: ContentVersionRecord & { scenarioTitle: string },
    now: Date,
  ): Promise<void> {
    await this.prisma.contentVersion.upsert({
      where: { id: record.id },
      create: {
        id: record.id,
        scenarioId: record.scenarioId,
        scenarioTitle: record.scenarioTitle,
        ruleText: record.ruleText,
        rulesData: toJson(record.rulesData),
        scenario: toJson(record.scenario),
        createdAt: now,
      },
      update: {},
    });
  }

  async find(id: string): Promise<ContentVersionRecord | null> {
    const row = await this.prisma.contentVersion.findUnique({ where: { id } });
    if (row === null) return null;
    return {
      id: row.id,
      scenarioId: row.scenarioId,
      ruleText: row.ruleText,
      rulesData: row.rulesData,
      scenario: row.scenario,
    };
  }
}

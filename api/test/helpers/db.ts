// 테스트마다 쓰는 임시 SQLite 파일. 저장소의 실제 구현과 마이그레이션의 SQL을 그대로 쓴다.

import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { AppConfig } from "../../src/config/config.js";
import { PrismaService } from "../../src/persistence/prisma.service.js";
import { testConfig } from "./config.js";

const MIGRATIONS = new URL("../../prisma/migrations/", import.meta.url).pathname;

function migrationStatements(): string[] {
  return readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .flatMap((name) =>
      readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf8")
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n")
        .split(/;\s*\n/),
    )
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");
}

export interface TestDb {
  config: AppConfig;
  prisma: PrismaService;
  close(): Promise<void>;
}

export function tempDatabaseUrl(): { url: string; remove(): void } {
  const dir = mkdtempSync(join(tmpdir(), "aidlc-dungeon-test-"));
  return {
    url: `file:${join(dir, "test.db")}`,
    remove: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export async function applyMigrations(prisma: PrismaService): Promise<void> {
  for (const statement of migrationStatements()) {
    await prisma.$executeRawUnsafe(statement);
  }
}

export async function createTestDb(overrides: Record<string, string> = {}): Promise<TestDb> {
  const file = tempDatabaseUrl();
  const config = testConfig({ DATABASE_URL: file.url, ...overrides });
  const prisma = new PrismaService(config);
  await prisma.onModuleInit();
  await applyMigrations(prisma);
  return {
    config,
    prisma,
    close: async () => {
      await prisma.$disconnect();
      file.remove();
    },
  };
}

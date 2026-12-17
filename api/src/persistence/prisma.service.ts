import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { PrismaClient, type Prisma } from "../generated/prisma/client.js";

/** 값을 JSON 열에 넣을 수 있는 모양으로 바꾼다. undefined인 필드는 빠진다. */
export function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super({ adapter: new PrismaBetterSqlite3({ url: config.databaseUrl }) });
  }

  async onModuleInit(): Promise<void> {
    // SQLite의 설정: WAL, 잠금 대기 5초, 외래 키 검사 (AP-19)
    await this.$queryRawUnsafe("PRAGMA journal_mode = WAL");
    await this.$queryRawUnsafe("PRAGMA busy_timeout = 5000");
    await this.$queryRawUnsafe("PRAGMA foreign_keys = ON");
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** 데이터베이스에 닿는지 본다. 상태 확인이 쓴다. */
  async ping(): Promise<boolean> {
    try {
      await this.$queryRawUnsafe("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }
}

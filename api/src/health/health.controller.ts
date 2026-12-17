import { Controller, Get, Inject, Res } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { Response } from "express";

import { Public } from "../auth/request-user.js";
import { ContentStore } from "../content/content.store.js";
import { PrismaService } from "../persistence/prisma.service.js";

/** 상태 확인 (AP-21). 데이터베이스에 한 번 닿아 보고, 콘텐츠가 읽혔는지를 답한다. */
@Controller("health")
export class HealthController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ContentStore) private readonly content: ContentStore,
  ) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: string; database: boolean; content: boolean }> {
    const database = await this.prisma.ping().then(
      () => true,
      () => false,
    );
    const content = this.content.loaded;
    const ok = database && content;
    if (!ok) response.status(503);
    return { status: ok ? "ok" : "unavailable", database, content };
  }
}

import { Inject, Injectable } from "@nestjs/common";

import { PrismaService } from "./prisma.service.js";
import type { UserRecord } from "./records.js";

@Injectable()
export class UserRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row === null ? null : { id: row.id, displayName: row.displayName };
  }

  /** 제공자의 사용자를 찾고, 없으면 만든다 (A-AUTH-4). 이름은 로그인할 때마다 맞춘다. */
  async upsertByProvider(input: {
    newId: string;
    provider: string;
    providerUserId: string;
    displayName: string;
    now: Date;
  }): Promise<UserRecord> {
    const row = await this.prisma.user.upsert({
      where: {
        provider_providerUserId: {
          provider: input.provider,
          providerUserId: input.providerUserId,
        },
      },
      create: {
        id: input.newId,
        provider: input.provider,
        providerUserId: input.providerUserId,
        displayName: input.displayName,
        createdAt: input.now,
      },
      update: { displayName: input.displayName },
    });
    return { id: row.id, displayName: row.displayName };
  }
}

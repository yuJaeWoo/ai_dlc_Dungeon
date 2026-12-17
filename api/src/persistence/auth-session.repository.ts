import { Inject, Injectable } from "@nestjs/common";

import { PrismaService } from "./prisma.service.js";
import type { UserRecord } from "./records.js";

@Injectable()
export class AuthSessionRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(input: {
    tokenHash: string;
    userId: string;
    expiresAt: Date;
    now: Date;
  }): Promise<void> {
    await this.prisma.authSession.create({
      data: {
        tokenHash: input.tokenHash,
        userId: input.userId,
        expiresAt: input.expiresAt,
        createdAt: input.now,
      },
    });
  }

  /** 살아 있는 세션의 사용자를 찾는다. 만료된 세션은 지우고 없는 것으로 다룬다 (AP-14). */
  async findUser(tokenHash: string, now: Date): Promise<UserRecord | null> {
    const row = await this.prisma.authSession.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (row === null) return null;
    if (row.expiresAt.getTime() <= now.getTime()) {
      await this.delete(tokenHash);
      return null;
    }
    return { id: row.user.id, displayName: row.user.displayName };
  }

  async delete(tokenHash: string): Promise<void> {
    await this.prisma.authSession.deleteMany({ where: { tokenHash } });
  }

  async deleteExpired(now: Date): Promise<void> {
    await this.prisma.authSession.deleteMany({ where: { expiresAt: { lte: now } } });
  }
}

import { Inject, Injectable } from "@nestjs/common";

import { PrismaService } from "./prisma.service.js";

export interface StoredCredential {
  ciphertext: string;
  last4: string;
}

@Injectable()
export class CredentialRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async find(userId: string): Promise<StoredCredential | null> {
    const row = await this.prisma.credential.findUnique({ where: { userId } });
    return row === null ? null : { ciphertext: row.ciphertext, last4: row.last4 };
  }

  async save(userId: string, credential: StoredCredential, now: Date): Promise<void> {
    await this.prisma.credential.upsert({
      where: { userId },
      create: { userId, ...credential, updatedAt: now },
      update: { ...credential, updatedAt: now },
    });
  }

  async delete(userId: string): Promise<void> {
    await this.prisma.credential.deleteMany({ where: { userId } });
  }
}

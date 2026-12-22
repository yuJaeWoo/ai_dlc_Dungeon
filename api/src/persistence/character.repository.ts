import type { CarriedItem, CharacterSheet } from "@aidlc-dungeon/shared";
import { Inject, Injectable } from "@nestjs/common";

import { readItems, readSheet } from "./json-columns.js";
import { PrismaService, toJson } from "./prisma.service.js";
import type { CharacterListRow, CharacterRecord } from "./records.js";

@Injectable()
export class CharacterRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  countByOwner(ownerId: string): Promise<number> {
    return this.prisma.character.count({ where: { ownerId } });
  }

  async create(input: {
    id: string;
    ownerId: string;
    sheet: CharacterSheet;
    items: CarriedItem[];
    now: Date;
  }): Promise<void> {
    await this.prisma.character.create({
      data: {
        id: input.id,
        ownerId: input.ownerId,
        // 목록에 쓰는 값은 일반 열로 함께 둔다
        name: input.sheet.name,
        className: input.sheet.className,
        backgroundName: input.sheet.backgroundName,
        level: input.sheet.level,
        adventuresCompleted: 0,
        sheet: toJson(input.sheet),
        items: toJson(input.items),
        createdAt: input.now,
        updatedAt: input.now,
      },
    });
  }

  listByOwner(ownerId: string): Promise<CharacterListRow[]> {
    return this.prisma.character.findMany({
      where: { ownerId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, className: true, backgroundName: true, level: true },
    });
  }

  /** 주인의 것만 찾는다. 남의 것은 없는 것과 같다 (A-AUTH-3). */
  async findOwned(ownerId: string, id: string): Promise<CharacterRecord | null> {
    const row = await this.prisma.character.findFirst({ where: { id, ownerId } });
    if (row === null) return null;
    return {
      id: row.id,
      ownerId: row.ownerId,
      adventuresCompleted: row.adventuresCompleted,
      sheet: readSheet(row.sheet),
      items: readItems(row.items),
    };
  }

  /** 모험 밖에서 주문을 골랐을 때 시트를 바꾼다. */
  async updateSheet(id: string, sheet: CharacterSheet, now: Date): Promise<void> {
    await this.prisma.character.update({
      where: { id },
      data: { sheet: toJson(sheet), level: sheet.level, updatedAt: now },
    });
  }
}

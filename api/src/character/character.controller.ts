import type { CharacterDetail, CharacterOptions, CharacterSummary } from "@aidlc-dungeon/shared";
import { Body, Controller, Get, Inject, Param, Post } from "@nestjs/common";

import { CurrentUser, Public, type RequestUser } from "../auth/request-user.js";
import { CharacterService } from "./character.service.js";

@Controller()
export class CharacterController {
  constructor(@Inject(CharacterService) private readonly characters: CharacterService) {}

  @Public()
  @Get("character-options")
  options(): CharacterOptions {
    return this.characters.options();
  }

  @Get("characters")
  list(@CurrentUser() user: RequestUser): Promise<CharacterSummary[]> {
    return this.characters.list(user.id);
  }

  @Post("characters")
  create(@CurrentUser() user: RequestUser, @Body() body: unknown): Promise<CharacterDetail> {
    return this.characters.create(user.id, body);
  }

  @Get("characters/:id")
  detail(@CurrentUser() user: RequestUser, @Param("id") id: string): Promise<CharacterDetail> {
    return this.characters.detail(user.id, id);
  }

  @Post("characters/:id/spells")
  chooseSpells(
    @CurrentUser() user: RequestUser,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<CharacterDetail> {
    return this.characters.chooseSpells(user.id, id, body);
  }
}

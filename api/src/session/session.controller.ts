import type { ScenarioSummary, SessionDetail, SessionSummary } from "@aidlc-dungeon/shared";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";

import { UserRateLimit, UserRateLimitGuard } from "../auth/rate-limit.guard.js";
import { CurrentUser, Public, type RequestUser } from "../auth/request-user.js";
import { SessionService } from "./session.service.js";
import { streamTurn } from "./turn-event-stream.js";
import { TurnService } from "./turn.service.js";

@Controller()
export class SessionController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(TurnService) private readonly turns: TurnService,
  ) {}

  @Public()
  @Get("scenarios")
  scenarios(): ScenarioSummary[] {
    return this.sessions.scenarios();
  }

  @Get("sessions")
  list(@CurrentUser() user: RequestUser): Promise<SessionSummary[]> {
    return this.sessions.list(user.id);
  }

  /** 시작할 때마다 LLM을 한 번 부르므로 횟수를 제한한다 */
  @Post("sessions")
  @UseGuards(UserRateLimitGuard)
  @UserRateLimit({ name: "session_start", limit: 20, windowMs: 3_600_000 })
  start(@CurrentUser() user: RequestUser, @Body() body: unknown): Promise<SessionDetail> {
    return this.sessions.start(user.id, body);
  }

  @Get("sessions/:id")
  open(@CurrentUser() user: RequestUser, @Param("id") id: string): Promise<SessionDetail> {
    return this.sessions.open(user.id, id);
  }

  @Delete("sessions/:id")
  @HttpCode(204)
  remove(@CurrentUser() user: RequestUser, @Param("id") id: string): Promise<void> {
    return this.sessions.remove(user.id, id);
  }

  /** 행동을 보낸다. 받을 수 없으면 보통의 오류로 답하고, 받았으면 이벤트의 흐름으로 답한다. */
  @Post("sessions/:id/turns")
  async submit(
    @CurrentUser() user: RequestUser,
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const run = await this.turns.submitAction(user.id, id, body);
    await streamTurn(request, response, run);
  }

  @Post("sessions/:id/turns/:turnId/narration")
  async resume(
    @CurrentUser() user: RequestUser,
    @Param("id") id: string,
    @Param("turnId") turnId: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const run = await this.turns.resumeNarration(user.id, id, turnId);
    await streamTurn(request, response, run);
  }

  @Post("sessions/:id/spells")
  chooseSpells(
    @CurrentUser() user: RequestUser,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<SessionDetail> {
    return this.sessions.chooseSpells(user.id, id, body);
  }
}

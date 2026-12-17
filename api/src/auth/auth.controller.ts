import type { Me } from "@aidlc-dungeon/shared";
import { Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";

import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { AuthService } from "./auth.service.js";
import { parseCookies, serializeCookie } from "./cookies.js";
import { UserRateLimit, UserRateLimitGuard } from "./rate-limit.guard.js";
import { CurrentUser, Public, type AuthedRequest, type RequestUser } from "./request-user.js";

const STATE_COOKIE = "aidlc_login_state";
const STATE_PATH = "/api/auth";
const STATE_MAX_AGE_MS = 10 * 60 * 1000;

function queryValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

@Controller()
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @UseGuards(UserRateLimitGuard)
  @UserRateLimit({ name: "login_start", limit: 10, windowMs: 60_000, by: "address" })
  @Get("auth/kakao/start")
  start(@Res() response: Response): void {
    const { url, state } = this.auth.startLogin();
    response.setHeader(
      "Set-Cookie",
      serializeCookie(STATE_COOKIE, state, {
        maxAgeMs: STATE_MAX_AGE_MS,
        secure: this.config.cookie.secure,
        path: STATE_PATH,
      }),
    );
    response.redirect(302, url);
  }

  @Public()
  @UseGuards(UserRateLimitGuard)
  @UserRateLimit({ name: "login_callback", limit: 10, windowMs: 60_000, by: "address" })
  @Get("auth/kakao/callback")
  async callback(@Req() request: AuthedRequest, @Res() response: Response): Promise<void> {
    const cookieState = parseCookies(request.headers.cookie)[STATE_COOKIE];
    const token = await this.auth.finishLogin(
      queryValue(request.query["code"]),
      queryValue(request.query["state"]),
      cookieState,
    );
    // state는 한 번 쓰고 지운다
    const cookies = [
      serializeCookie(STATE_COOKIE, "", {
        maxAgeMs: 0,
        secure: this.config.cookie.secure,
        path: STATE_PATH,
      }),
    ];
    if (token !== null) {
      cookies.push(
        serializeCookie(this.config.cookie.name, token, {
          maxAgeMs: this.config.cookie.maxAgeMs,
          secure: this.config.cookie.secure,
        }),
      );
    }
    response.setHeader("Set-Cookie", cookies);
    response.redirect(
      302,
      token === null ? `${this.config.appOrigin}/login?error=1` : `${this.config.appOrigin}/`,
    );
  }

  @Post("auth/logout")
  @HttpCode(204)
  async logout(
    @Req() request: AuthedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(request.authToken);
    response.setHeader(
      "Set-Cookie",
      serializeCookie(this.config.cookie.name, "", {
        maxAgeMs: 0,
        secure: this.config.cookie.secure,
      }),
    );
  }

  @Get("me")
  me(@CurrentUser() user: RequestUser): Me {
    return { id: user.id, displayName: user.displayName };
  }
}

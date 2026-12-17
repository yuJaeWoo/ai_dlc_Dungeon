import type { CredentialStatus } from "@aidlc-dungeon/shared";
import { Body, Controller, Delete, Get, Inject, Put, UseGuards } from "@nestjs/common";

import { UserRateLimit, UserRateLimitGuard } from "../auth/rate-limit.guard.js";
import { CurrentUser, type RequestUser } from "../auth/request-user.js";
import { CredentialService } from "./credential.service.js";

@Controller("credential")
export class CredentialController {
  constructor(@Inject(CredentialService) private readonly credentials: CredentialService) {}

  @Get()
  status(@CurrentUser() user: RequestUser): Promise<CredentialStatus> {
    return this.credentials.status(user.id);
  }

  /** 등록할 때마다 제공자에게 확인하므로 횟수를 제한한다 */
  @Put()
  @UseGuards(UserRateLimitGuard)
  @UserRateLimit({ name: "key_register", limit: 10, windowMs: 3_600_000 })
  register(@CurrentUser() user: RequestUser, @Body() body: unknown): Promise<CredentialStatus> {
    return this.credentials.register(user.id, body);
  }

  @Delete()
  remove(@CurrentUser() user: RequestUser): Promise<CredentialStatus> {
    return this.credentials.remove(user.id);
  }
}

import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { ApiException } from "../common/api-exception.js";
import { CLOCK, type Clock } from "../common/clock.js";
import { ID_GENERATOR, sha256Hex, type IdGenerator } from "../common/ids.js";
import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { AuthSessionRepository } from "../persistence/auth-session.repository.js";
import { UserRepository } from "../persistence/user.repository.js";
import { parseCookies } from "./cookies.js";
import { IS_PUBLIC, type AuthedRequest, type RequestUser } from "./request-user.js";

/**
 * 요청의 사용자를 정한다 (A-AUTH-1, AP-14).
 * 쿠키의 값을 해시해 서버 세션을 찾는다. 개발용 고정 사용자는 설정으로 켰을 때만 쓴다 (A-AUTH-5).
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private devUser: Promise<RequestUser> | null = null;

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(AuthSessionRepository) private readonly authSessions: AuthSessionRepository,
    @Inject(UserRepository) private readonly users: UserRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.resolve(request);
    if (user !== null) request.user = user;
    if (isPublic === true) return true;
    if (user === null) throw new ApiException("unauthenticated");
    return true;
  }

  private async resolve(request: AuthedRequest): Promise<RequestUser | null> {
    const token = parseCookies(request.headers.cookie)[this.config.cookie.name];
    if (token !== undefined && token !== "") {
      const user = await this.authSessions.findUser(sha256Hex(token), this.clock.now());
      if (user !== null) {
        request.authToken = token;
        return user;
      }
    }
    if (!this.config.devFixedUser) return null;
    this.devUser ??= this.users.upsertByProvider({
      newId: this.ids.id(),
      provider: "dev",
      providerUserId: "dev",
      displayName: "개발용 사용자",
      now: this.clock.now(),
    });
    return this.devUser;
  }
}

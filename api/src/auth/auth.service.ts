import { timingSafeEqual } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { ApiException } from "../common/api-exception.js";
import { CLOCK, type Clock } from "../common/clock.js";
import { ID_GENERATOR, sha256Hex, type IdGenerator } from "../common/ids.js";
import { singleLine } from "../common/text.js";
import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { AuthSessionRepository } from "../persistence/auth-session.repository.js";
import { UserRepository } from "../persistence/user.repository.js";
import { KAKAO_CLIENT, type KakaoClient } from "./kakao.client.js";

function same(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** 로그인 (A7, A-AUTH, AP-14). */
@Injectable()
export class AuthService {
  constructor(
    @Inject(KAKAO_CLIENT) private readonly kakao: KakaoClient | null,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(UserRepository) private readonly users: UserRepository,
    @Inject(AuthSessionRepository) private readonly authSessions: AuthSessionRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
  ) {}

  /** 카카오가 돌려보낼 주소. 웹과 같은 출처의 /api 아래다 */
  private get redirectUri(): string {
    return `${this.config.appOrigin}/api/auth/kakao/callback`;
  }

  startLogin(): { url: string; state: string } {
    if (this.kakao === null)
      throw new ApiException("not_found", "카카오 로그인이 설정되지 않았습니다.");
    const state = this.ids.secret();
    return { url: this.kakao.authorizeUrl(state, this.redirectUri), state };
  }

  /**
   * 돌아온 요청을 확인하고 새 서버 세션을 만든다. 쿠키에 넣을 값을 돌려주고, 실패하면 null이다.
   * 로그인 전에 쓰던 식별자를 이어 쓰지 않는다.
   */
  async finishLogin(
    code: string | undefined,
    state: string | undefined,
    cookieState: string | undefined,
  ): Promise<string | null> {
    if (this.kakao === null) return null;
    if (code === undefined || code === "" || state === undefined || cookieState === undefined)
      return null;
    if (!same(state, cookieState)) return null;
    const kakaoUser = await this.kakao.fetchUser(code, this.redirectUri);
    if (kakaoUser === null) return null;

    const now = this.clock.now();
    // 이름은 화면과 GM의 입력에 값으로 들어간다. 제어 문자를 걷어 내고 길이를 줄인다
    const displayName = singleLine(kakaoUser.nickname).slice(0, 40) || "모험가";
    const user = await this.users.upsertByProvider({
      newId: this.ids.id(),
      provider: "kakao",
      providerUserId: kakaoUser.id,
      displayName,
      now,
    });
    await this.authSessions.deleteExpired(now);
    const token = this.ids.secret();
    await this.authSessions.create({
      tokenHash: sha256Hex(token),
      userId: user.id,
      expiresAt: new Date(now.getTime() + this.config.cookie.maxAgeMs),
      now,
    });
    return token;
  }

  async logout(token: string | undefined): Promise<void> {
    if (token !== undefined) await this.authSessions.delete(sha256Hex(token));
  }
}

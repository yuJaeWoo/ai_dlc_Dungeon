// 카카오 로그인의 바깥 호출. 테스트는 가짜를 넣는다. 실제 호출은 테스트하지 않는다.

import type { AppConfig } from "../config/config.js";

export interface KakaoUser {
  id: string;
  nickname: string;
}

export interface KakaoClient {
  authorizeUrl(state: string, redirectUri: string): string;
  /** 인가 코드로 사용자를 얻는다. 어느 단계든 실패하면 null */
  fetchUser(code: string, redirectUri: string): Promise<KakaoUser | null>;
}

export const KAKAO_CLIENT = Symbol("KAKAO_CLIENT");

const TIMEOUT_MS = 10_000;

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export class HttpKakaoClient implements KakaoClient {
  constructor(
    private readonly kakao: NonNullable<AppConfig["kakao"]>,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  authorizeUrl(state: string, redirectUri: string): string {
    const query = new URLSearchParams({
      client_id: this.kakao.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      state,
    });
    return `https://kauth.kakao.com/oauth/authorize?${query.toString()}`;
  }

  async fetchUser(code: string, redirectUri: string): Promise<KakaoUser | null> {
    try {
      const tokenResponse = await this.fetchImpl("https://kauth.kakao.com/oauth/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded;charset=utf-8" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: this.kakao.clientId,
          client_secret: this.kakao.clientSecret,
          redirect_uri: redirectUri,
          code,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!tokenResponse.ok) return null;
      const accessToken = record(await tokenResponse.json())["access_token"];
      if (typeof accessToken !== "string") return null;

      const userResponse = await this.fetchImpl("https://kapi.kakao.com/v2/user/me", {
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!userResponse.ok) return null;
      const body = record(await userResponse.json());
      const id = body["id"];
      if (typeof id !== "number" && typeof id !== "string") return null;
      const nickname =
        record(record(body["kakao_account"])["profile"])["nickname"] ??
        record(body["properties"])["nickname"];
      return { id: String(id), nickname: typeof nickname === "string" ? nickname : "모험가" };
    } catch {
      // 오류 객체는 버린다. 요청의 비밀 값이 들어 있을 수 있다
      return null;
    }
  }
}

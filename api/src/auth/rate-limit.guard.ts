// 경로별 요청 수 제한 (AP-18a). 모든 경로에 거는 주소별 제한은 @nestjs/throttler가 맡는다.
//
// 인스턴스 하나에서 도는 서버이므로 세는 곳은 메모리다. 서버가 다시 뜨면 처음부터 센다.

import {
  HttpException,
  Inject,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { ThrottlerGuard } from "@nestjs/throttler";

import { CLOCK, type Clock } from "../common/clock.js";
import type { AuthedRequest } from "./request-user.js";

export interface UserLimit {
  name: string;
  limit: number;
  windowMs: number;
  /** 누구를 기준으로 세는가. 기본은 로그인한 사용자다 */
  by?: "user" | "address";
}

const USER_LIMIT = "aidlc:user-limit";
/** 이 경로를 사용자 한 명(또는 주소 하나)이 정해진 시간 안에 부를 수 있는 횟수. */
export const UserRateLimit = (limit: UserLimit): MethodDecorator => SetMetadata(USER_LIMIT, limit);

@Injectable()
export class UserRateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, { startedAt: number; count: number }>();

  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const limit = this.reflector.get<UserLimit | undefined>(USER_LIMIT, context.getHandler());
    if (limit === undefined) return true;
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const subject = limit.by === "address" ? (request.ip ?? "unknown") : request.user?.id;
    if (subject === undefined) return true;

    const now = this.clock.now().getTime();
    const key = `${limit.name}:${subject}`;
    const current = this.windows.get(key);
    if (current === undefined || now - current.startedAt >= limit.windowMs) {
      this.sweep(now);
      this.windows.set(key, { startedAt: now, count: 1 });
      return true;
    }
    if (current.count >= limit.limit) throw new HttpException("rate limited", 429);
    current.count += 1;
    return true;
  }

  /** 오래된 창을 치운다. 한 시간보다 긴 창은 쓰지 않는다 */
  private sweep(now: number): void {
    if (this.windows.size < 1000) return;
    for (const [key, window] of this.windows) {
      if (now - window.startedAt > 3_600_000) this.windows.delete(key);
    }
  }
}

/**
 * 주소 하나가 보내는 요청을 경로와 상관없이 합쳐 센다.
 * 라이브러리의 기본은 경로마다 따로 세는 것이라, 경로를 바꿔 가며 보내면 제한이 듣지 않는다.
 */
@Injectable()
export class AddressThrottlerGuard extends ThrottlerGuard {
  protected override generateKey(_context: ExecutionContext, suffix: string, name: string): string {
    return `${name}:${suffix}`;
  }
}

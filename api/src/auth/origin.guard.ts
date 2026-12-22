import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

import { ApiException } from "../common/api-exception.js";
import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** 상태를 바꾸는 요청은 Origin 헤더가 설정된 출처와 같아야 한다. 없으면 거부한다 (AP-14). */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    if (request.headers.origin !== this.config.appOrigin) {
      throw new ApiException("unauthenticated", "허용되지 않은 출처의 요청입니다.");
    }
    return true;
  }
}

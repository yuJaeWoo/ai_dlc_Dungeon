import { createParamDecorator, SetMetadata, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

import { ApiException } from "../common/api-exception.js";

export interface RequestUser {
  id: string;
  displayName: string;
}

export type AuthedRequest = Request & { user?: RequestUser; authToken?: string };

export const IS_PUBLIC = "aidlc:public";
/** 로그인 없이 받는 경로 (A-AUTH-1). 붙이지 않은 경로는 모두 로그인이 필요하다. */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC, true);

/** 가드가 확인한 사용자. 본문이나 경로에서 온 값이 아니다 (A-AUTH-2). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestUser => {
    const user = context.switchToHttp().getRequest<AuthedRequest>().user;
    if (user === undefined) throw new ApiException("unauthenticated");
    return user;
  },
);

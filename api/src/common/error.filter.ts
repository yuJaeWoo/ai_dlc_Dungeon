// 모든 예외를 ApiError 하나의 모양으로 바꾼다 (API-NFR-41c).
// 모르는 예외는 internal로 답하고, 세부는 로그에만 남긴다.

import type { ApiError, ApiErrorCode } from "@aidlc-dungeon/shared";
import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from "@nestjs/common";
import type { Response } from "express";

import { ApiException, defaultMessage, statusOf } from "./api-exception.js";

function codeOfStatus(status: number): ApiErrorCode {
  if (status === 401 || status === 403) return "unauthenticated";
  if (status === 404 || status === 405) return "not_found";
  if (status === 429) return "rate_limited";
  if (status >= 400 && status < 500) return "invalid_input";
  return "internal";
}

@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger("ApiErrorFilter");

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    let body: ApiError;
    let status: number;

    if (exception instanceof ApiException) {
      status = exception.status;
      body = { code: exception.code, message: exception.message };
      if (exception.fields !== undefined) body.fields = [...exception.fields];
    } else if (exception instanceof HttpException) {
      // 프레임워크가 낸 오류 (없는 경로, 깨진 본문, 요청 수 제한). 안내는 우리 글로 바꾼다
      const code = codeOfStatus(exception.getStatus());
      status = statusOf(code);
      body = { code, message: defaultMessage(code) };
    } else {
      status = 500;
      body = { code: "internal", message: defaultMessage("internal") };
      // 오류는 종류와 메시지만 남긴다. 객체를 통째로 찍지 않는다 (AP-22)
      const name = exception instanceof Error ? exception.name : typeof exception;
      const message = exception instanceof Error ? exception.message : "알 수 없는 오류";
      this.logger.error(`${name}: ${message}`);
    }

    // 스트림을 이미 보내기 시작했으면 상태 코드를 바꿀 수 없다
    if (response.headersSent) {
      response.end();
      return;
    }
    response.status(status).json(body);
  }
}

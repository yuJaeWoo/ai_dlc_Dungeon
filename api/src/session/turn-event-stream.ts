// 턴의 이벤트를 text/event-stream으로 흘려보낸다 (AP-4).

import type { TurnEvent } from "@aidlc-dungeon/shared";
import type { Request, Response } from "express";

import type { TurnRun } from "./turn.service.js";

/** 중간 계층이 조용한 연결을 끊지 않게 주석 줄을 보내는 간격 */
export const HEARTBEAT_MS = 15_000;

export function formatEvent(event: TurnEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

/**
 * 준비된 턴을 돌리며 이벤트를 보낸다. 턴이 끝나야 돌아온다.
 * 연결이 먼저 끊기면 취소 신호를 준다. 그 뒤에 어떻게 할지는 턴 처리가 정한다 (AP-3).
 */
export async function streamTurn(
  request: Request,
  response: Response,
  run: TurnRun,
): Promise<void> {
  response.status(200);
  response.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  response.setHeader("Cache-Control", "no-cache, no-transform");
  response.setHeader("Connection", "keep-alive");
  response.setHeader("X-Accel-Buffering", "no");
  response.flushHeaders();

  const abort = new AbortController();
  let finished = false;
  const onClose = (): void => {
    if (!finished) abort.abort();
  };
  response.on("close", onClose);
  request.on("aborted", onClose);

  const heartbeat = setInterval(() => {
    if (!response.writableEnded && !response.destroyed) response.write(": ping\n\n");
  }, HEARTBEAT_MS);

  try {
    await run((event) => {
      if (response.writableEnded || response.destroyed) throw new Error("연결이 끊겼다.");
      response.write(formatEvent(event));
    }, abort.signal);
  } finally {
    finished = true;
    clearInterval(heartbeat);
    if (!response.writableEnded) response.end();
  }
}

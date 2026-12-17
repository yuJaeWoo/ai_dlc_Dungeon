// 턴 스트림 읽기 (WP-5). POST의 응답을 조각으로 읽어 이벤트로 바꾼다.
import type { TurnEvent } from "@aidlc-dungeon/shared";
import { createParser } from "eventsource-parser";
import { SETTINGS } from "@/lib/settings";
import type { UiError } from "@/lib/ui-error";
import { failureFromResponse } from "./http";
import { parseTurnEvent } from "./turnEventGuard";

/** 스트림이 어떻게 끝났는가. 턴이 끝났는지는 받은 이벤트로 안다 (WP-1). */
export type StreamEnd = "closed" | "stalled" | "error";

export interface TurnStreamHandlers {
  /** 스트림이 시작되기 전에 거절됐다 */
  rejected: (error: UiError) => void;
  event: (event: TurnEvent) => void;
  ended: (how: StreamEnd) => void;
}

export interface TurnStreamRequest {
  /** /api 뒤의 경로 */
  path: string;
  body?: unknown;
}

/**
 * 턴 스트림을 연다. signal로 끊으면 아무것도 알리지 않는다.
 * 돌려주는 약속은 읽기가 끝나면 풀린다. 실패로 던지지 않는다.
 */
export async function openTurnStream(
  request: TurnStreamRequest,
  handlers: TurnStreamHandlers,
  signal: AbortSignal,
  stallMs: number = SETTINGS.streamStallMs,
): Promise<void> {
  const controller = new AbortController();
  const onOuterAbort = (): void => {
    controller.abort();
  };
  signal.addEventListener("abort", onOuterAbort);
  if (signal.aborted) controller.abort();

  let stalled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const touch = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      controller.abort();
    }, stallMs);
  };
  const finish = (how: StreamEnd): void => {
    if (!signal.aborted) handlers.ended(stalled ? "stalled" : how);
  };

  try {
    touch();
    let response: Response;
    try {
      response = await fetch(`/api${request.path}`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers:
          request.body === undefined
            ? { Accept: "text/event-stream" }
            : { Accept: "text/event-stream", "Content-Type": "application/json" },
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: controller.signal,
      });
    } catch {
      // 서버가 요청을 받았는지 알 수 없다. 끊긴 스트림으로 다룬다 (WP-6)
      finish("error");
      return;
    }

    if (!response.ok) {
      const failure = await failureFromResponse(response);
      if (!signal.aborted) {
        handlers.rejected({
          code: failure.code,
          message: failure.message,
          fields: failure.fields,
          network: failure.network,
        });
      }
      return;
    }
    if (response.body === null) {
      finish("error");
      return;
    }

    const parser = createParser({
      onEvent: (message) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(message.data);
        } catch {
          return;
        }
        const event = parseTurnEvent(parsed);
        // 모르는 모양은 버리고 계속한다
        if (event !== null && !signal.aborted) handlers.event(event);
      },
    });
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        // 주석 줄(: ping)도 조각으로 오므로 여기서 시각이 고쳐진다
        touch();
        parser.feed(decoder.decode(chunk.value, { stream: true }));
      }
    } catch {
      finish("error");
      return;
    }
    finish("closed");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onOuterAbort);
  }
}

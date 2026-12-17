// 테스트용 가짜 fetch. 실제 통신은 하지 않는다.
import { vi } from "vitest";

export interface FakeCall {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
  signal: AbortSignal | null;
}

type Responder = (call: FakeCall) => Response | Promise<Response>;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function apiError(
  code: string,
  message = "서버의 글",
  status = 400,
  fields?: unknown,
): Response {
  return json({ code, message, ...(fields === undefined ? {} : { fields }) }, status);
}

/** SSE의 본문. 조각은 넣는 대로 흘러가고, close로 닫는다. */
export function sseStream() {
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  return {
    response: new Response(body, {
      status: 200,
      headers: { "Content-Type": "text/event-stream; charset=utf-8" },
    }),
    send(event: unknown) {
      const type = (event as { type: string }).type;
      controller.enqueue(encoder.encode(`event: ${type}\ndata: ${JSON.stringify(event)}\n\n`));
    },
    raw(text: string) {
      controller.enqueue(encoder.encode(text));
    },
    close() {
      controller.close();
    },
    fail() {
      controller.error(new Error("끊김"));
    },
  };
}

/**
 * 주소와 방법으로 응답을 고르는 가짜 fetch를 건다.
 * routes의 열쇠는 "GET /me" 꼴이다. 없는 주소는 테스트를 실패시킨다.
 */
export function stubFetch(routes: Record<string, Responder | Response | object>) {
  const calls: FakeCall[] = [];
  const impl = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = init?.method ?? "GET";
    const call: FakeCall = {
      url,
      method,
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
      headers: (init?.headers ?? {}) as Record<string, string>,
      signal: init?.signal ?? null,
    };
    calls.push(call);
    const key = `${method} ${url.replace(/^\/api/, "")}`;
    if (!(key in routes)) throw new Error(`가짜 fetch에 없는 요청: ${key}`);
    const route = routes[key];
    if (typeof route === "function") return await (route as Responder)(call);
    if (route instanceof Response) return route.clone();
    return json(route);
  };
  const mock = vi.fn(impl);
  vi.stubGlobal("fetch", mock);
  return { calls, mock, routes };
}

/** 끊길 때까지 응답하지 않는 요청 */
export function hang(call: FakeCall): Promise<Response> {
  return new Promise((_, reject) => {
    const abort = (): void => {
      reject(new DOMException("aborted", "AbortError"));
    };
    if (call.signal?.aborted === true) abort();
    call.signal?.addEventListener("abort", abort);
  });
}

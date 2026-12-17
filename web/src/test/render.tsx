// 화면을 띄우는 도우미. 받아 둔 자료의 보관소를 테스트마다 새로 만든다.
import { QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { createQueryClient } from "@/api/queries";

export function renderScreen(
  ui: ReactElement,
): RenderResult & { client: ReturnType<typeof createQueryClient> } {
  const client = createQueryClient();
  // 테스트에서는 다시 하기를 기다리지 않는다
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, retry: false } });
  const result = render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
  return Object.assign(result, { client });
}

// 홈의 할 일 (business-logic-model.md 2.3절). 보여 줄 뿐 막지 않는다 (W-NAV-7).
import type { CredentialStatus } from "@aidlc-dungeon/shared";

export interface Todo {
  key: "key" | "character" | "adventure";
  text: string;
  href: string;
}

export function todosFor(
  credential: CredentialStatus,
  characterCount: number,
  sessionCount: number,
): Todo[] {
  const todos: Todo[] = [];
  const hasKey = credential.source !== "none";
  if (!hasKey)
    todos.push({ key: "key", text: "Claude API 키를 등록해 주세요", href: "/settings/key" });
  if (characterCount === 0) {
    todos.push({ key: "character", text: "첫 캐릭터를 만들어 보세요", href: "/characters/new" });
  }
  if (hasKey && characterCount > 0 && sessionCount === 0) {
    todos.push({ key: "adventure", text: "첫 모험을 시작해 보세요", href: "/adventures" });
  }
  return todos;
}

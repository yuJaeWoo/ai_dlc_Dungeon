// 플레이 화면과 일꾼을 잇는다. 화면을 떠나면 스트림과 시계를 모두 끊는다.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useInvalidate } from "@/api/queries";
import { setLeaveQuestion } from "@/lib/leaveGuard";
import { PLAY_TEXT } from "@/lib/text";
import { isTurnBusy } from "../state/playReducer";
import type { PlayEvent } from "../state/types";
import { INITIAL_SNAPSHOT, PlayRuntime, type PlaySnapshot } from "./PlayRuntime";

export interface PlaySession extends PlaySnapshot {
  dispatch: (event: PlayEvent) => void;
  /** 처음 받기를 다시 한다 */
  retry: () => void;
}

export function usePlaySession(sessionId: string): PlaySession {
  const [snapshot, setSnapshot] = useState<PlaySnapshot>(INITIAL_SNAPSHOT);
  const runtime = useRef<PlayRuntime | null>(null);
  const invalidate = useInvalidate();
  const sessionsChanged = useRef(invalidate.sessionsChanged);
  useEffect(() => {
    sessionsChanged.current = invalidate.sessionsChanged;
  });

  useEffect(() => {
    const created = new PlayRuntime(sessionId, {
      onChange: setSnapshot,
      onSessionChanged: () => {
        sessionsChanged.current();
      },
    });
    runtime.current = created;
    created.start();
    return () => {
      created.dispose();
      runtime.current = null;
    };
  }, [sessionId]);

  // 턴이 처리되는 중에 떠나려 하면 한 번 묻는다 (W-PLAY-10)
  const busy = snapshot.state !== null && isTurnBusy(snapshot.state);
  useEffect(() => {
    if (!busy) return;
    setLeaveQuestion(PLAY_TEXT.leaveConfirm);
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      setLeaveQuestion(null);
      window.removeEventListener("beforeunload", warn);
    };
  }, [busy]);

  const dispatch = useCallback((event: PlayEvent): void => {
    runtime.current?.dispatch(event);
  }, []);
  const retry = useCallback((): void => {
    runtime.current?.load();
  }, []);

  return { ...snapshot, dispatch, retry };
}

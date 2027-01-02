"use client";

import { useEffect, useRef, useState } from "react";

/** app/globals.css 의 .dialog-back[data-closing] 과 같은 시간. */
const EXIT_MS = 200;

/**
 * 창이 사라지는 모습을 보여 준 뒤 실제로 닫는다.
 * 창을 닫는 일만 맡긴다. 저장 · 삭제한 결과는 기다리지 말고 바로 반영한다 — 사라지는 동안이나 응답을 기다리는 동안
 * 창이 먼저 닫히면 여기에 맡긴 일은 일어나지 않는다.
 * 키보드(Esc)로 닫을 때는 쓰지 않는다 — 키를 누른 사람은 이미 다음 일로 넘어갔다.
 */
export function useClosing(onClose: () => void) {
  const [closing, setClosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function close() {
    // 이미 닫힌 창의 늦은 응답이 그 뒤에 연 창을 닫지 않게 한다.
    if (!alive.current || timer.current) return;
    setClosing(true);
    timer.current = setTimeout(onClose, EXIT_MS);
  }

  return { closing, close };
}

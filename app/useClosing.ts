"use client";

import { useEffect, useRef, useState } from "react";

/** app/globals.css 의 .dialog-back[data-closing] 과 같은 시간. */
const EXIT_MS = 200;

/**
 * 창이 사라지는 모습을 보여 준 뒤 실제로 닫는다.
 * 키보드(Esc)로 닫을 때는 쓰지 않는다 — 키를 누른 사람은 이미 다음 일로 넘어갔다.
 */
export function useClosing() {
  const [closing, setClosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function closeThen(done: () => void) {
    if (timer.current) return;
    setClosing(true);
    timer.current = setTimeout(done, EXIT_MS);
  }

  return { closing, closeThen };
}

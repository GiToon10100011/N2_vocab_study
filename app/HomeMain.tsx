"use client";

import { useEffect, useState, type ReactNode } from "react";

let opened = false;

/** 홈의 틀. 앱을 열 때 한 번만 내용이 떠오르고, 다른 화면에서 돌아왔을 때는 바로 보인다(.rise, app/globals.css). */
export function HomeMain({ children }: { children: ReactNode }) {
  const [still] = useState(() => opened);
  useEffect(() => {
    opened = true;
  }, []);
  return (
    <main className="split" data-still={still || undefined}>
      {children}
    </main>
  );
}

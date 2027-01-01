"use client";

import type { CSSProperties } from "react";
import type { QueueCard } from "@/lib/types";

export type SessionCard = QueueCard & { retry?: boolean };

/* ------------------------------------------------------------------ *
 * 카드의 두 칸
 *
 * 자리는 늘 같다: 위 = 한자, 밑줄 위 = 읽기, 둘째 칸 = 뜻. 질문은 답이 들어갈 자리에 나온다.
 * 답을 열어도 이미 보이던 글자는 움직이지 않는다(app/globals.css 의 .study, e2e/design.spec.ts).
 *
 * 중요: 정답은 공개 전까지 DOM 에 넣지 않는다. 숨기는 게 아니라 렌더하지 않는 것이다
 * (브라우저 찾기/개발자도구 누출 방지). 빈 자리는 내용 없는 칸으로만 잡아 둔다.
 * ------------------------------------------------------------------ */

type FaceProps = { card: SessionCard; revealed: boolean };

/** 글자 수. 크기를 정하는 CSS 가 쓴다. */
const fit = (text: string) => ({ "--n": [...text].length }) as CSSProperties;

/** 첫째 칸: 한자 자리와 읽기 자리. */
export function CardStage({ card, revealed }: FaceProps) {
  const w = card.word;
  const open = revealed || card.kind === "learn";
  // 가나만으로 쓰는 단어(きっかけ, バランス)는 표기와 읽기가 같다. 같은 글자를 두 번 보여줘도 정보가 늘지 않으므로
  // 한 자리에만 쓴다. 읽기 -> 뜻 카드면 문제에서 보이던 읽기 자리, 나머지는 한자 자리다.
  const kanaOnly = w.surface === w.reading;

  const showKanji = card.kind === "r2m" ? open && !kanaOnly : true;
  const showReading = card.kind === "r2m" || (open && !kanaOnly);
  const askReading = card.kind === "s2r" && !open;
  // 답을 연 뒤에는 표기를 골라 복사할 수 있다.
  const noSelect = open ? "" : "no-select";

  return (
    <>
      <div className="stage-kanji">
        {showKanji && (
          <div
            className={`fit-kanji ${noSelect}`}
            style={fit(w.surface)}
            data-one={[...w.surface].length === 1 ? "" : undefined}
            data-testid="card-kanji"
            lang="ja"
          >
            {w.surface}
          </div>
        )}
      </div>
      <div className="stage-reading" data-line={showReading || askReading ? "" : undefined}>
        {showReading && (
          <div
            className={`fit-reading ${noSelect}`}
            style={fit(w.reading)}
            data-testid="card-reading"
            lang="ja"
          >
            {w.reading}
          </div>
        )}
        {askReading && <p className="ml-auto text-[24px] pc:text-[32px]">읽기는?</p>}
      </div>
    </>
  );
}

/** 뜻이 길수록 작게. 단어장의 뜻은 2자부터 22자까지 있다. */
function meaningSize(text: string): string {
  const n = [...text].length;
  return n <= 5 ? "meaning-l" : n <= 10 ? "meaning-m" : "meaning-s";
}

/** 둘째 칸의 뜻 자리. 뜻을 묻는 카드면 공개 전에 질문이 여기 나온다. */
export function CardAnswer({ card, revealed }: FaceProps) {
  const open = revealed || card.kind === "learn";
  if (open) {
    return (
      <p className={meaningSize(card.word.meaning_ko)} data-testid="card-meaning">
        {card.word.meaning_ko}
      </p>
    );
  }
  return card.kind === "s2r" ? null : <p className="meaning-l">뜻은?</p>;
}

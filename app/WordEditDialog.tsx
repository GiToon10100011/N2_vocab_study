"use client";

import { useEffect, useRef, useState } from "react";
import { deleteWordAction, setSuspendedAction, updateWordAction } from "@/lib/actions/words";
import { hasNonKana, normalizeReading } from "@/lib/kana";
import { stageLabel } from "@/lib/srs";
import type { Word } from "@/lib/types";
import { Field, Key, shortDay } from "./ui";
import { useClosing } from "./useClosing";

/**
 * 단어 수정 창.
 * 목록 안에 폼을 펼치면 행 높이가 들쭉날쭉해지고 컨테이너 밖으로 삐져나온다.
 * 목록의 레이아웃을 전혀 건드리지 않도록 화면 위에 띄운다.
 *
 * onSaved · onDeleted 는 결과가 나오는 즉시 부른다. 그때 창은 이미 닫혔을 수도 있으니 창을 닫는 일은 onClose 에서만 한다.
 * 여는 쪽은 key 로 단어를 구별한다 — 앞 창이 사라지는 동안 다른 단어를 열 수 있다.
 */
export function WordEditDialog({
  word,
  onClose,
  onSaved,
  onDeleted,
}: {
  word: Word;
  onClose: () => void;
  onSaved: (word: Word) => void;
  onDeleted: (word: Word) => void;
}) {
  const [surface, setSurface] = useState(word.surface);
  const [reading, setReading] = useState(word.reading);
  const [meaning, setMeaning] = useState(word.meaning_ko);
  const [accepted, setAccepted] = useState(word.accepted_meanings ?? "");
  const [day, setDay] = useState(word.study_day);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement>(null);
  const { closing, close } = useClosing(onClose);

  const readingKana = normalizeReading(reading) || surface.trim();
  const showPreview = reading.trim().length > 0 && readingKana !== reading.trim();

  useEffect(() => {
    firstRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save() {
    if (busy) return;
    if (!surface.trim() || !meaning.trim()) {
      setErr("표기와 뜻은 비울 수 없습니다.");
      return;
    }
    if (hasNonKana(readingKana)) {
      setErr(`읽기에 가나가 아닌 문자가 남아 있습니다: ${readingKana}`);
      return;
    }
    setBusy(true);
    const res = await updateWordAction(word.id, {
      surface: surface.trim(),
      reading: readingKana,
      meaning_ko: meaning.trim(),
      study_day: day,
      // 바꾸지 않았으면 보내지 않는다 — 열이 없는 DB 에서도 다른 수정이 그대로 되고, 이 값이 없는 곳에서 연 창이 지우지 않는다.
      ...(accepted.trim() !== (word.accepted_meanings ?? "").trim() ? { accepted_meanings: accepted } : {}),
    });
    setBusy(false);
    if (res.ok) {
      onSaved(res.word);
      close();
    } else if (res.reason === "duplicate") setErr("같은 표기·읽기의 단어가 이미 있습니다.");
    else setErr("저장하지 못했습니다.");
  }

  async function remove() {
    if (busy) return;
    if (!confirm(`"${word.surface}" 를 삭제할까요? 복습 기록도 함께 사라집니다.`)) return;
    setBusy(true);
    await deleteWordAction(word.id);
    setBusy(false);
    onDeleted(word);
    close();
  }

  async function toggleSuspend() {
    if (busy) return;
    setBusy(true);
    await setSuspendedAction(word.id, !word.suspended);
    setBusy(false);
    onSaved({ ...word, suspended: !word.suspended });
    close();
  }

  return (
    <div
      className="dialog-back"
      data-closing={closing || undefined}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="word-edit-title" className="dialog on-black">
        <div className="flex items-center justify-between">
          <h2 id="word-edit-title" className="text-[24px] leading-tight">
            단어 수정
          </h2>
          <button type="button" onClick={close} className="text-btn">
            닫기 <Key>Esc</Key>
          </button>
        </div>

        <div className="mt-3.5 flex flex-col gap-3.5">
          <Field label="표기">
            <input
              ref={firstRef}
              value={surface}
              onChange={(e) => setSurface(e.target.value)}
              lang="ja"
              className="input"
            />
          </Field>

          <div>
            <Field label="읽기" hint="로마자로 써도 됩니다">
              <input
                value={reading}
                onChange={(e) => setReading(e.target.value)}
                onBlur={() => setReading(readingKana)}
                lang="ja"
                autoCapitalize="none"
                spellCheck={false}
                className="input"
              />
            </Field>
            {showPreview && (
              <p className="mt-1.5">
                → <span lang="ja">{readingKana}</span>
              </p>
            )}
          </div>

          <Field label="뜻">
            <input value={meaning} onChange={(e) => setMeaning(e.target.value)} lang="ko" className="input" />
          </Field>

          <div>
            <Field label="정답으로만 인정하는 뜻">
              <input
                value={accepted}
                onChange={(e) => setAccepted(e.target.value)}
                lang="ko"
                placeholder="쉼표로 나눕니다"
                aria-describedby="word-edit-accepted"
                className="input"
              />
            </Field>
            <p id="word-edit-accepted" className="note mt-1.5">
              실전 테스트의 「이것도 정답」으로 더해집니다. 채점에만 쓰이고 복습 카드에는 보이지 않습니다. 잘못
              더했으면 여기서 지웁니다.
            </p>
          </div>

          <Field label="학습일">
            <input
              type="date"
              value={day}
              onChange={(e) => e.target.value && setDay(e.target.value)}
              className="input text-[16px]"
            />
          </Field>
        </div>

        {err && (
          <p role="alert" className="appear mt-3.5 text-[14px] text-red-ink">
            {err}
          </p>
        )}

        <p className="note mt-3.5 tabular-nums">
          {stageLabel(word.stage)}, 다음 복습 {shortDay(word.next_review)}, 정답 {word.correct_count} / 오답{" "}
          {word.wrong_count}, 연속 {word.streak}
          {word.suspended && ", 보류됨"}
        </p>

        <div className="mt-3.5 flex gap-2">
          <button type="button" onClick={() => void save()} disabled={busy} className="pill pill-fill flex-1">
            저장
          </button>
          <button type="button" onClick={() => void toggleSuspend()} disabled={busy} className="pill">
            {word.suspended ? "보류 해제" : "보류"}
          </button>
          <button type="button" onClick={() => void remove()} disabled={busy} className="pill line-red">
            삭제
          </button>
        </div>
      </div>
    </div>
  );
}

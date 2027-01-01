"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PasteForm } from "./PasteForm";
import { WordEditDialog } from "../WordEditDialog";
import { Badge, Chip, DayPicker, Field, Key, Shell, shortDay } from "../ui";
import { addWordAction, lookupSurfaceAction } from "@/lib/actions/words";
import {
  hasNonKana,
  isAllKana,
  normalizeReading,
  pushRomajiKey,
  readingFromRomaji,
  toKatakanaReading,
} from "@/lib/kana";
import { diffDays, stageLabel } from "@/lib/srs";
import type { StudyDayGroup, Word } from "@/lib/types";

type Field = "surface" | "reading" | "meaning";

interface Entry {
  word: Word;
  /** 이미 있던 단어라 뜻만 갱신된 경우 */
  merged: boolean;
  /** 이 화면에서 방금 저장한 줄. 처음부터 있던 줄과 달리 스며들며 나타난다. */
  fresh?: boolean;
}

/** 선택한 날짜가 몇 일차 / 몇 주차인지, 그 날에 몇 개가 들어있는지. */
function describeDay(days: StudyDayGroup[], date: string) {
  const known = days.map((d) => d.study_day);
  const all = known.includes(date) ? known : [...known, date].sort();
  return {
    dayIndex: all.indexOf(date) + 1,
    weekIndex: Math.floor(diffDays(date, all[0]) / 7) + 1,
    total: days.find((d) => d.study_day === date)?.total ?? 0,
  };
}

export function AddForm({
  initialRecent,
  initialDays,
  today,
}: {
  initialRecent: Word[];
  initialDays: StudyDayGroup[];
  today: string;
}) {
  const [studyDay, setStudyDay] = useState(today);
  const [days, setDays] = useState<StudyDayGroup[]>(initialDays);
  const [surface, setSurface] = useState("");
  const [reading, setReading] = useState(""); // 친 그대로 둔다. 확정 변환은 칸을 떠날 때 한 번만.
  const [meaning, setMeaning] = useState("");
  const [recent, setRecent] = useState<Entry[]>(
    initialRecent.map((word) => ({ word, merged: false })),
  );
  const [tab, setTab] = useState<"one" | "paste">("one");
  const [editing, setEditing] = useState<Word | null>(null);
  /** 표기 칸이 IME 조합 중인가. 조합 중에는 값이 가나라서 "가나 전용 단어"로 오판하면 안 된다. */
  const [composingSurface, setComposingSurface] = useState(false);
  /** 표기 칸에서 잡아낸 로마자와 그걸로 만든 읽기 제안. 맞는지 눈으로 확인하라고 같이 보여준다. */
  const [guess, setGuess] = useState<{ romaji: string; kana: string } | null>(null);
  const [dupes, setDupes] = useState<Word[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const surfaceRef = useRef<HTMLInputElement>(null);
  const readingRef = useRef<HTMLInputElement>(null);
  const meaningRef = useRef<HTMLInputElement>(null);

  // IME 조합 중에 눌린 Enter 는 "변환 확정"이므로 필드 이동에 쓰면 안 된다.
  const composing = useRef(false);
  /** 표기 칸에서 눌린 물리 키를 로마자로 모은다. IME 표시와 무관하게 온전하다. */
  const romaji = useRef("");
  /** 한 단어를 여러 번 조합해 넣는 경우(普 + 及) 읽기를 이어 붙인다. */
  const accumKana = useRef("");
  /** 읽기 칸을 직접 건드렸으면 자동 채움을 멈춘다. */
  const readingTouched = useRef(false);

  const focus = (f: Field) => {
    const el = f === "surface" ? surfaceRef : f === "reading" ? readingRef : meaningRef;
    el.current?.focus();
  };

  // 표기가 전부 가나인 단어(きっかけ, バランス)는 읽기가 표기와 같을 수밖에 없다.
  // 추정하지 않고 확정한다.
  // 조합이 끝난 뒤에만 "표기가 가나뿐인 단어"로 판정한다.
  const surfaceIsKana = !composingSurface && isAllKana(surface.trim());
  const readingKana = surfaceIsKana ? surface.trim() : normalizeReading(reading);
  const showPreview = !surfaceIsKana && reading.trim().length > 0 && readingKana !== reading.trim();

  /** 목록에서 빼고 그 학습일의 개수도 줄인다. */
  function removeFromRecent(w: Word) {
    setRecent((r) => r.filter((e) => e.word.id !== w.id));
    setDays((prev) =>
      prev.map((g) =>
        g.study_day === w.study_day ? { ...g, total: Math.max(0, g.total - 1) } : g,
      ),
    );
  }

  const reset = useCallback(() => {
    setSurface("");
    setReading("");
    setMeaning("");
    setDupes([]);
    setGuess(null);
    romaji.current = "";
    accumKana.current = "";
    readingTouched.current = false;
    focus("surface");
  }, []);

  const save = useCallback(async () => {
    if (saving) return;
    const s = surface.trim();
    const m = meaning.trim();
    if (!s || !readingKana || !m) {
      setError("세 칸을 모두 채워주세요.");
      return;
    }
    // 로마자가 남아 있으면 저장하지 않는다. 틀린 읽기는 없는 것보다 나쁘다.
    if (hasNonKana(readingKana)) {
      setError(`읽기에 가나가 아닌 문자가 남아 있습니다: ${readingKana}`);
      focus("reading");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await addWordAction({
        surface: s,
        reading: readingKana,
        meaning_ko: m,
        studyDay,
      });
      if (res.ok) {
        const entry = { word: res.word, merged: res.merged, fresh: true };
        setRecent((r) => [entry, ...r.filter((e) => e.word.id !== res.word.id)].slice(0, 30));
        if (!res.merged) {
          const d = res.word.study_day;
          setDays((prev) =>
            prev.some((g) => g.study_day === d)
              ? prev.map((g) => (g.study_day === d ? { ...g, total: g.total + 1 } : g))
              : [
                  ...prev,
                  { study_day: d, dayIndex: 0, weekIndex: 0, total: 1, dueToday: 0, newCount: 1 },
                ].sort((a, b) => a.study_day.localeCompare(b.study_day)),
          );
        }
        reset();
      } else {
        setError("입력값을 확인해주세요.");
      }
    } catch {
      setError("저장에 실패했습니다. 네트워크를 확인해주세요.");
    } finally {
      setSaving(false);
    }
  }, [surface, readingKana, meaning, saving, reset, studyDay]);

  // 표기를 입력하는 동안 중복을 미리 알려준다.
  useEffect(() => {
    const s = surface.trim();
    const t = setTimeout(() => {
      if (s.length === 0) {
        setDupes([]);
        return;
      }
      lookupSurfaceAction(s)
        .then(setDupes)
        .catch(() => setDupes([]));
    }, 350);
    return () => clearTimeout(t);
  }, [surface]);

  function onEnter(e: React.KeyboardEvent<HTMLInputElement>, next: Field | "submit") {
    if (e.key !== "Enter") return;
    if (e.nativeEvent.isComposing || composing.current) return;
    e.preventDefault();
    if (next === "submit") {
      void save();
      return;
    }
    // 읽기 칸을 떠날 때 로마자를 가나로 확정한다.
    if (next === "meaning") setReading(readingKana);
    focus(next);
  }

  const dayInfo = describeDay(days, studyDay);

  return (
    <Shell
      title="단어 추가"
      current="/add"
      links={[
        { href: "/words", label: "단어 목록" },
        { href: "/", label: "홈으로" },
      ]}
    >
      <div className="px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pc:max-w-[640px] pc:px-0">
        <section className="rule flex flex-col gap-3.5 pt-4 pb-5 pc:pt-0">
          <DayPicker value={studyDay} today={today} onChange={setStudyDay} />
          <p className="note tabular-nums">
            <b className="font-extrabold">{dayInfo.dayIndex}일차</b>, {dayInfo.weekIndex}주차, 이 날 {dayInfo.total}개
          </p>
          <div className="flex gap-2">
            <Chip on={tab === "one"} onClick={() => setTab("one")}>
              한 개씩
            </Chip>
            <Chip on={tab === "paste"} onClick={() => setTab("paste")}>
              여러 개 붙여넣기
            </Chip>
          </div>
        </section>

        {tab === "paste" ? (
          <PasteForm
            studyDay={studyDay}
            onDone={(n) => {
              setDays((prev) =>
                prev.some((g) => g.study_day === studyDay)
                  ? prev.map((g) =>
                      g.study_day === studyDay ? { ...g, total: g.total + n } : g,
                    )
                  : [
                      ...prev,
                      {
                        study_day: studyDay,
                        dayIndex: 0,
                        weekIndex: 0,
                        total: n,
                        dueToday: 0,
                        newCount: n,
                      },
                    ].sort((a, b) => a.study_day.localeCompare(b.study_day)),
              );
            }}
          />
        ) : (
        <div className="flex flex-col gap-[18px] pt-5">
          <Field label="표기" hint="일본어 키보드">
            <input
              ref={surfaceRef}
              autoFocus
              value={surface}
              lang="ja"
              className="input h-16 text-[28px]"
              onChange={(e) => {
                setSurface(e.target.value);
                // 표기를 비우면 그 단어에 딸린 읽기도 함께 비운다. 남겨두면 다음 단어에
                // 이전 읽기가 섞여 들어간다.
                if (e.target.value === "") {
                  romaji.current = "";
                  accumKana.current = "";
                  readingTouched.current = false;
                  setGuess(null);
                  setReading("");
                }
              }}
              onCompositionStart={() => {
                composing.current = true;
                setComposingSurface(true);
              }}
              onCompositionEnd={(e) => {
                composing.current = false;
                setComposingSurface(false);
                const typed = romaji.current;
                romaji.current = "";
                const kana = readingFromRomaji(typed, e.currentTarget.value);
                if (!kana) return;
                accumKana.current += kana;
                if (!readingTouched.current) {
                  setReading(accumKana.current);
                  setGuess({ romaji: typed, kana: accumKana.current });
                }
              }}
              onKeyDown={(e) => {
                // IME 가 키를 가로채도 code 는 물리 키를 그대로 알려준다.
                romaji.current = pushRomajiKey(romaji.current, e.code);
                onEnter(e, surfaceIsKana ? "meaning" : "reading");
              }}
            />
          </Field>

          <div>
            <Field label="읽기" hint="로마자로 쳐도 됩니다, fukyuu → ふきゅう">
            <input
              ref={readingRef}
              value={surfaceIsKana ? surface.trim() : reading}
              readOnly={surfaceIsKana}
              lang="ja"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="add-reading-note"
              // 금색 = 자동으로 채운 읽기다. 눈으로 확인하고 넘어간다.
              className={`input h-16 text-[28px] ${surfaceIsKana || guess ? "line-gold" : ""}`}
              onChange={(e) => {
                readingTouched.current = true;
                setGuess(null);
                setReading(e.target.value);
              }}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onBlur={() => !surfaceIsKana && setReading(readingKana)}
              onKeyDown={(e) => onEnter(e, "meaning")}
            />
            </Field>
            {/* 상태 안내는 label 밖에 둔다. 안에 두면 이 칸의 이름에 「표기」가 들어가 위 칸과 구별되지 않는다. */}
            <div id="add-reading-note">
              {surfaceIsKana ? (
                <p className="note mt-1.5">가나 단어라 표기와 같게 확정했습니다.</p>
              ) : guess ? (
                <p className="note mt-1.5">
                  표기에서 친 {guess.romaji} 로 채웠습니다. 맞는지 확인하세요.
                </p>
              ) : null}
              {showPreview && (
                <p className="mt-1.5 flex items-center gap-3 text-[20px]">
                  <span>
                    → <span lang="ja">{readingKana}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReading(toKatakanaReading(reading))}
                    className="pill pill-sm"
                  >
                    가타카나로
                  </button>
                </p>
              )}
            </div>
          </div>

          <Field label="뜻" hint="여러 개면 쉼표로 구분">
            <input
              ref={meaningRef}
              value={meaning}
              lang="ko"
              className="input"
              onChange={(e) => setMeaning(e.target.value)}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={() => {
                composing.current = false;
              }}
              onKeyDown={(e) => onEnter(e, "submit")}
            />
          </Field>

          {dupes.length > 0 && (
            <div className="appear rounded-[13px] border-2 border-gold px-[18px] py-3.5">
              {dupes.map((d) => (
                <p key={d.id}>
                  이미 있음: <span lang="ja">{d.surface} {d.reading}</span> {d.meaning_ko} ({stageLabel(d.stage)},
                  다음 복습 {shortDay(d.next_review)})
                </p>
              ))}
              <p className="note mt-1">같은 표기와 읽기로 저장하면 진도는 그대로 두고 뜻만 갱신됩니다.</p>
            </div>
          )}

          {error && (
            <p role="alert" className="appear text-red-ink">
              {error}
            </p>
          )}

          <div>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="pill pill-fill pill-lg w-full"
            >
              저장
            </button>
            <p className="mt-2">
              <Key>Enter 는 다음 칸으로, 마지막 칸에서는 저장하고 첫 칸으로 갑니다.</Key>
            </p>
          </div>
        </div>
        )}

        <section className="pt-8">
          <h2 className="text-[20px]">최근 추가 {recent.length}개</h2>
          {recent.length === 0 && <p className="py-3 font-normal">아직 없습니다.</p>}
          <ul>
            {recent.map(({ word: w, merged, fresh }) => (
              <li key={w.id} className={`rule ${fresh ? "row-in" : ""}`}>
                <button
                  type="button"
                  onClick={() => setEditing(w)}
                  className="press flex w-full flex-wrap items-baseline gap-x-3 py-3 text-left"
                >
                  <span className="word" lang="ja">
                    {w.surface}
                  </span>
                  {w.surface !== w.reading && (
                    <span className="font-normal" lang="ja">
                      {w.reading}
                    </span>
                  )}
                  {merged && <Badge tone="gold">뜻 갱신</Badge>}
                  <span className="ml-auto text-right">{w.meaning_ko}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {editing && (
        <WordEditDialog
          word={editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setRecent((r) => r.map((e) => (e.word.id === next.id ? { ...e, word: next } : e)));
            setEditing(null);
          }}
          onDeleted={(w) => {
            removeFromRecent(w);
            setEditing(null);
          }}
        />
      )}
    </Shell>
  );
}

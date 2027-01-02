"use client";

import { useRef, useState } from "react";
import { addMistakeAction } from "@/lib/actions/mistakes";
import {
  MISTAKE_CATEGORIES,
  MISTAKE_REF_MAX,
  MISTAKE_SOURCES,
  MISTAKE_SOURCE_LABEL,
  MISTAKE_TEXT_MAX,
  isBlankMistake,
  joinChoices,
  keptAfterSave,
  splitChoices,
  validateMistake,
  type KeptFields,
  type Mistake,
  type MistakeInvalid,
  type MistakeSource,
} from "@/lib/mistakes";
import { saveStudyRangeAction } from "@/lib/actions/study-ranges";
import { addDays } from "@/lib/srs";
import { Badge, Chip, DayPicker, Field, Key, Shell } from "../../ui";
import {
  RANGE_SKIPPED_TEXT,
  STUDY_RANGE_MAX,
  draftStudyRange,
  planFormSave,
  validateStudyRange,
  type StudyRange,
  type StudyRangeInvalid,
} from "@/lib/study-ranges";

/**
 * 칸 순서는 Obsidian 「오답 보고 형식」과 같다. Enter 체인도 이 순서로 흐른다.
 * 선택지는 개수가 문항마다 달라 목록으로 따로 받고, 문항 번호와 고른 답 사이에 낀다.
 */
const FIELDS = [
  { key: "ref", label: "문항 번호", hint: "12, Part A-3 처럼 자유롭게", lang: undefined },
  { key: "chosen", label: "고른 답", hint: "", lang: "ja" },
  { key: "answer", label: "정답", hint: "", lang: "ja" },
  { key: "why", label: "왜 틀렸다고 생각하는지", hint: "한 줄", lang: "ko" },
] as const;
type FieldKey = (typeof FIELDS)[number]["key"];

const EMPTY: Record<FieldKey, string> = { ref: "", chosen: "", answer: "", why: "" };

/** 선택지 한 줄. id 는 가운데 줄을 지워도 다른 줄의 입력이 섞이지 않게 하는 열쇠다. */
interface ChoiceRow {
  id: number;
  text: string;
}

const ERROR_TEXT: Record<MistakeInvalid, string> = {
  source: "출처를 골라주세요.",
  category: "분류를 골라주세요.",
  empty: "문항 번호나 내용을 한 칸 이상 적어주세요.",
  too_long: `너무 깁니다. 문항 번호는 ${MISTAKE_REF_MAX}자, 나머지 칸은 ${MISTAKE_TEXT_MAX}자까지입니다.`,
};

/** 직전 오답에서 남겨 둔 칸만 있는데 저장을 눌렀다. 그대로 보내면 같은 오답이 한 번 더 들어간다. */
const NOTHING_NEW_TEXT = "직전 오답에서 남겨 둔 그대로라 저장하지 않았습니다. 고른 답이나 정답을 적어주세요.";

const RANGE_ERROR_TEXT: Record<StudyRangeInvalid, string> = {
  source: "출처를 골라주세요.",
  number: `시작 번호와 끝 번호를 1~${STUDY_RANGE_MAX} 사이의 숫자로 적어주세요.`,
  order: "끝 번호가 시작 번호보다 앞입니다.",
};

export function MistakeForm({
  today,
  initialSource,
  initialRef,
  initialRanges,
}: {
  today: string;
  initialSource: MistakeSource;
  initialRef: string;
  /** 최근에 적은 풀이 범위. 표가 아직 없는 DB 에서는 null 이고, 그때는 범위 칸을 감춘다. */
  initialRanges: StudyRange[] | null;
}) {
  const [studyDay, setStudyDay] = useState(today);
  const [source, setSource] = useState<MistakeSource>(initialSource);
  const [ranges, setRanges] = useState(initialRanges);
  /** 범위 칸에 친 그대로. 학습일이나 출처를 바꾸면 그 날 그 교재의 것으로 다시 채운다. */
  const [range, setRange] = useState(() =>
    draftStudyRange(initialRanges ?? [], initialSource, today),
  );
  const [rangeError, setRangeError] = useState<string | null>(null);
  /** 오답은 저장했는데 범위는 저장하지 않았을 때 그 이유. 오류가 아니라 알림이다. */
  const [rangeNote, setRangeNote] = useState<string | null>(null);
  const fromRef = useRef<HTMLInputElement>(null);
  const toRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState({ ...EMPTY, ref: initialRef });
  const [choices, setChoices] = useState<ChoiceRow[]>([{ id: 0, text: "" }]);
  const [category, setCategory] = useState("");
  /** 이 화면에서 방금 적은 것. 저장됐는지 눈으로 확인하는 용도이고 목록 화면을 대신하지 않는다. */
  const [saved, setSaved] = useState<Mistake[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * 직전 오답에서 남겨 둔 칸(keptAfterSave). 남은 값 그대로이고 분류도 그대로라면 오답을 적는 중이 아니다 —
   * 남은 칸을 둔 채로 범위를 저장하려는 것이다. 처음 열 때는 직전 오답의 문항 번호만 이어받는다.
   */
  const kept = useRef<KeptFields>({ ref: initialRef, question: "", why: "", category: "" });
  const inputs = useRef<Partial<Record<FieldKey, HTMLInputElement | null>>>({});
  const categoryInputs = useRef<Partial<Record<string, HTMLInputElement | null>>>({});
  const choiceInputs = useRef(new Map<number, HTMLInputElement>());
  const addChoiceRef = useRef<HTMLButtonElement>(null);
  const nextChoiceId = useRef(1);
  /** 방금 만든 줄. 화면에 붙는 순간 커서를 옮긴다. */
  const focusChoice = useRef<number | null>(null);
  // IME 조합 중에 눌린 Enter 는 "변환 확정"이므로 칸 이동에 쓰면 안 된다.
  const composing = useRef(false);

  /** 분류로 커서를 옮긴다. 골라 둔 것이 있으면 그 줄, 없으면 첫 줄이다(옮기기만 하고 고르지는 않는다). */
  function focusCategory() {
    categoryInputs.current[category || MISTAKE_CATEGORIES[0].name]?.focus();
  }

  /**
   * 저장 버튼 하나가 오답과 풀이 범위를 함께 다룬다(무엇을 저장할지는 planFormSave 가 정한다).
   * 둘은 따로 실패할 수 있다. 오답이 먼저 저장되고 범위가 실패하면 오답은 남고 범위만 다시 누르면 된다 —
   * 저장 뒤 남겨 둔 칸은 내용으로 세지 않으므로 다시 눌러도 오답은 두 번 가지 않는다.
   */
  async function save() {
    if (saving) return;
    const input = {
      source,
      category,
      ...values,
      question: joinChoices(choices.map((c) => c.text)),
    };
    // 표가 없는 DB 에서는 범위 칸이 없으므로 범위를 다루지 않는다.
    const rangeText = ranges ? range : { from: "", to: "" };
    // 분류를 새로 골랐다면 오답을 적으려는 것이다. 남겨 둔 칸은 직전 오답에서 채워져 있을 뿐이다.
    const mistakeBlank =
      (!input.category || input.category === kept.current.category) &&
      isBlankMistake(input, kept.current);
    const plan = planFormSave({ mistakeBlank, ...rangeText });

    // 범위를 검증한다. 이미 저장된 같은 값은 다시 보내지 않는다.
    let rangeToSave: { from_no: number; to_no: number } | null = null;
    let rangeInvalid: StudyRangeInvalid | null = null;
    if (plan.range) {
      const checked = validateStudyRange({ source, ...rangeText });
      if (!checked.ok) rangeInvalid = checked.reason;
      else if (
        !(ranges ?? []).some(
          (r) =>
            r.source === source &&
            r.study_day === studyDay &&
            r.from_no === checked.value.from_no &&
            r.to_no === checked.value.to_no,
        )
      ) {
        rangeToSave = checked.value;
      }
    }

    setRangeError(null);
    setRangeNote(null);

    // 범위만 저장하려는데 보낼 것이 없다(이미 저장된 값 그대로다). 오답 칸을 비워 두고 누른 것과 같으니
    // 예전 오답 저장이 하던 대로 빈 칸을 알린다.
    const saveMistake = plan.mistake || (rangeToSave === null && rangeInvalid === null);
    if (saveMistake) {
      const checked = validateMistake(input);
      if (!checked.ok) {
        // 오답이 저장되지 않으면 범위도 보내지 않는다. 오답 없이 범위만 따로 저장되어 어긋나지 않게.
        setError(ERROR_TEXT[checked.reason]);
        if (checked.reason === "category") focusCategory();
        else inputs.current.ref?.focus();
        return;
      }
      // 남겨 둔 칸만으로 검증을 통과했다(마스터1500). 새로 적은 것이 없으니 같은 오답을 또 넣지 않는다.
      if (mistakeBlank) {
        setError(NOTHING_NEW_TEXT);
        inputs.current.chosen?.focus();
        return;
      }
    } else if (rangeInvalid) {
      setError(null);
      setRangeError(RANGE_ERROR_TEXT[rangeInvalid]);
      // 시작 번호는 채워져 있는 경우가 많다. 비어 있을 때만 그쪽으로 간다.
      (range.from.trim() === "" ? fromRef : toRef).current?.focus();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (saveMistake) {
        try {
          const res = await addMistakeAction({ ...input, studyDay });
          if (!res.ok) {
            setError(ERROR_TEXT[res.reason]);
            return;
          }
          setSaved((s) => [res.mistake, ...s]);
          // 무엇을 남길지는 출처가 정한다(keptAfterSave). 고른 답과 정답은 늘 비운다.
          const next = keptAfterSave(res.mistake);
          kept.current = next;
          setValues({ ...EMPTY, ref: next.ref, why: next.why });
          // 선택지를 남기면 친 줄 그대로 둔다. 남기지 않을 때, 선택지 없이 넘긴 문항이었다면(줄이 0개)
          // 다음 문항도 줄 없이 시작한다. 문법 회상처럼 선택지가 없는 문항이 이어질 때 Enter 한 번을 아낀다.
          if (!next.question) {
            const fresh: ChoiceRow = { id: nextChoiceId.current++, text: "" };
            setChoices((c) => (c.length === 0 ? [] : [fresh]));
          }
          setCategory(next.category);
          if (plan.rangeSkipped) setRangeNote(RANGE_SKIPPED_TEXT[plan.rangeSkipped]);
        } catch {
          setError("오답 저장에 실패했습니다. 네트워크를 확인해주세요.");
          return;
        }
      }

      if (rangeToSave) {
        try {
          const res = await saveStudyRangeAction({
            source,
            from: rangeToSave.from_no,
            to: rangeToSave.to_no,
            studyDay,
          });
          if (!res.ok) {
            setRangeError(RANGE_ERROR_TEXT[res.reason]);
          } else {
            const done = res.range;
            setRanges((rs) => [
              done,
              ...(rs ?? []).filter(
                (r) => r.source !== done.source || r.study_day !== done.study_day,
              ),
            ]);
            setRange({ from: String(done.from_no), to: String(done.to_no) });
          }
        } catch {
          setRangeError("범위 저장에 실패했습니다. 네트워크를 확인해주세요.");
        }
      } else if (rangeInvalid) {
        // 범위가 틀려도 오답은 막지 않았다. 저장한 뒤에 범위 쪽 문제를 따로 알린다.
        setRangeError(RANGE_ERROR_TEXT[rangeInvalid]);
      }

      // 오답을 적었든 범위를 적었든 이어서 다음 오답을 적는다.
      const ref = inputs.current.ref;
      if (ref) {
        ref.focus();
        ref.setSelectionRange(ref.value.length, ref.value.length);
      }
    } finally {
      setSaving(false);
    }
  }

  /** 학습일이나 출처를 바꾼다. 범위 칸은 그 날 그 교재의 것으로 다시 채운다. */
  function pick(nextSource: MistakeSource, nextDay: string) {
    setSource(nextSource);
    setStudyDay(nextDay);
    setRange(draftStudyRange(ranges ?? [], nextSource, nextDay));
    setRangeError(null);
    setRangeNote(null);
  }

  /** 칸을 넘기는 Enter 인가. IME 조합을 확정하는 Enter 는 아니다. */
  function isNextKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return false;
    // Safari 는 조합을 확정하는 Enter 를 compositionend 뒤에 보내서 isComposing 으로는
    // 걸러지지 않는다. 그 키는 keyCode 가 229 다.
    return !(e.nativeEvent.isComposing || composing.current || e.keyCode === 229);
  }

  function onEnter(e: React.KeyboardEvent<HTMLInputElement>, index: number) {
    if (!isNextKey(e)) return;
    e.preventDefault();
    // 문항 번호 다음은 선택지다. 줄이 없으면 건너뛴다.
    if (FIELDS[index].key === "ref" && choices.length > 0) {
      choiceInputs.current.get(choices[0].id)?.focus();
      return;
    }
    const next = FIELDS[index + 1];
    if (next) inputs.current[next.key]?.focus();
    else focusCategory();
  }

  function addChoice() {
    const id = nextChoiceId.current++;
    focusChoice.current = id;
    setChoices((c) => [...c, { id, text: "" }]);
  }

  function removeChoice(id: number) {
    const at = choices.findIndex((c) => c.id === id);
    // 커서를 잃으면 폰에서 키보드가 내려간다. 지운 자리의 다음 줄, 없으면 앞줄로 옮긴다.
    const neighbor = choices[at + 1] ?? choices[at - 1];
    if (neighbor) choiceInputs.current.get(neighbor.id)?.focus();
    else addChoiceRef.current?.focus();
    setChoices((c) => c.filter((row) => row.id !== id));
  }

  function onChoiceEnter(e: React.KeyboardEvent<HTMLInputElement>, index: number) {
    if (!isNextKey(e)) return;
    e.preventDefault();
    // 빈 줄에서 Enter = 선택지는 여기까지. 빈 줄을 거두고 고른 답으로 간다.
    if (e.currentTarget.value.trim() === "") {
      const id = choices[index].id;
      inputs.current.chosen?.focus();
      setChoices((c) => c.filter((row) => row.id !== id));
      return;
    }
    const next = choices[index + 1];
    if (next) choiceInputs.current.get(next.id)?.focus();
    else addChoice();
  }

  function field(index: number) {
    const f = FIELDS[index];
    return (
      <Field label={f.label} hint={f.hint}>
        <input
          ref={(el) => {
            inputs.current[f.key] = el;
          }}
          autoFocus={index === 0}
          value={values[f.key]}
          lang={f.lang}
          maxLength={f.key === "ref" ? MISTAKE_REF_MAX : MISTAKE_TEXT_MAX}
          enterKeyHint="next"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={`input ${f.key === "why" ? "text-[16px]" : ""}`}
          onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={(e) => onEnter(e, index)}
        />
      </Field>
    );
  }

  /** 번호 칸. 숫자 자판이 뜨고, 채워 둔 번호는 지우지 않고 바로 덮어쓸 수 있게 통째로 고른다. */
  function rangeInput(key: "from" | "to") {
    const isFrom = key === "from";
    return (
      <input
        ref={isFrom ? fromRef : toRef}
        aria-label={isFrom ? "시작 번호" : "끝 번호"}
        value={range[key]}
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={4}
        enterKeyHint={isFrom ? "next" : "done"}
        autoComplete="off"
        className="input w-[92px] px-2 text-center text-[24px] tabular-nums"
        onChange={(e) => setRange((r) => ({ ...r, [key]: e.target.value }))}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (!isNextKey(e)) return;
          e.preventDefault();
          if (isFrom) toRef.current?.focus();
          else void save();
        }}
      />
    );
  }

  const last = saved[0];
  const dayLabel =
    studyDay === today ? "오늘" : studyDay === addDays(today, -1) ? "어제" : studyDay;
  const dayRanges = MISTAKE_SOURCES.flatMap((s) =>
    (ranges ?? []).filter((r) => r.source === s && r.study_day === studyDay),
  );

  return (
    <Shell title="오답 기록" current="/mistakes/new">
      <div className="px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pc:max-w-[640px] pc:px-0">
        <section className="rule flex flex-col gap-3.5 pt-4 pb-5 pc:pt-0">
          <DayPicker value={studyDay} today={today} onChange={(d) => pick(source, d)} />

          <div role="group" aria-label="출처" className="flex flex-wrap gap-2">
            {MISTAKE_SOURCES.map((s) => (
              <Chip key={s} on={source === s} onClick={() => pick(s, studyDay)}>
                {MISTAKE_SOURCE_LABEL[s]}
              </Chip>
            ))}
          </div>

          {ranges && (
            <div>
              <div className="flex items-center gap-2.5 text-[20px]">
                <span className="mr-auto text-[16px]">푼 범위</span>
                {rangeInput("from")}
                ~
                {rangeInput("to")}
              </div>
              <p className="note mt-2">
                {dayRanges.length > 0
                  ? `${dayLabel} 저장된 범위 · ${dayRanges
                      .map(
                        (r) =>
                          `${MISTAKE_SOURCE_LABEL[r.source]} ${r.from_no}~${r.to_no}번 (${
                            r.to_no - r.from_no + 1
                          }문항)`,
                      )
                      .join(" · ")}`
                  : `${dayLabel} 저장된 범위가 없습니다`}
              </p>
              <p className="note">새 오답 없이 저장하면 범위만 저장됩니다. 교재마다 하루 한 줄입니다.</p>
              {rangeError && (
                <p role="alert" className="appear mt-1 text-[14px] text-red-ink">
                  {rangeError}
                </p>
              )}
              {rangeNote && <p className="appear mt-1 text-[14px]">{rangeNote}</p>}
            </div>
          )}
        </section>

        <div className="flex flex-col gap-[18px] pt-5">
          {field(0)}

          <div role="group" aria-label="선택지" className="flex flex-col gap-2">
            <span>
              선택지 <span className="note">한 줄에 하나, 없으면 비워 둡니다</span>
            </span>
            {choices.length > 0 && (
              <ol className="flex flex-col gap-2">
                {choices.map((row, i) => (
                  <li key={row.id} className="flex items-center gap-2.5">
                    <span aria-hidden className="w-3.5 shrink-0 text-[20px] tabular-nums">
                      {i + 1}
                    </span>
                    <input
                      ref={(el) => {
                        if (!el) {
                          choiceInputs.current.delete(row.id);
                          return;
                        }
                        choiceInputs.current.set(row.id, el);
                        if (focusChoice.current === row.id) {
                          focusChoice.current = null;
                          el.focus();
                        }
                      }}
                      aria-label={`선택지 ${i + 1}`}
                      value={row.text}
                      lang="ja"
                      maxLength={MISTAKE_TEXT_MAX}
                      enterKeyHint="next"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="input flex-1"
                      onChange={(e) => {
                        const text = e.target.value;
                        setChoices((c) => c.map((r) => (r.id === row.id ? { ...r, text } : r)));
                      }}
                      onCompositionStart={() => {
                        composing.current = true;
                      }}
                      onCompositionEnd={() => {
                        composing.current = false;
                      }}
                      onKeyDown={(e) => onChoiceEnter(e, i)}
                    />
                    {/* Tab 으로 칸을 넘길 때 걸리지 않게 뺀다. 빈 줄은 저장되지 않으므로 지우지 않아도 된다. */}
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={`선택지 ${i + 1} 삭제`}
                      onClick={() => removeChoice(row.id)}
                      className="pill min-h-12 w-12 shrink-0 px-0"
                    >
                      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                        <path d="M2 2 14 14M14 2 2 14" stroke="currentColor" strokeWidth="3" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <button ref={addChoiceRef} type="button" onClick={addChoice} className="pill min-h-12 text-[14px]">
              선택지 추가
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {field(1)}
            {field(2)}
          </div>
          {field(3)}

          <div>
            <div className="flex min-h-11 items-center justify-between">
              <span>
                분류 <span className="note">하나를 고릅니다</span>
              </span>
              {/* 라디오는 한 번 고르면 스스로 풀 수 없다. 분류가 남으면 오답 없는 날 범위만 저장할 수 없다. */}
              {category && (
                <button
                  type="button"
                  className="text-btn"
                  onClick={() => {
                    setCategory("");
                    focusCategory();
                  }}
                >
                  분류 지우기
                </button>
              )}
            </div>
            <div role="radiogroup" aria-label="분류" className="mt-1.5">
              {MISTAKE_CATEGORIES.map((c) => (
                <label
                  key={c.name}
                  className="press rule grid min-h-[58px] grid-cols-[20px_minmax(0,1fr)] items-center gap-x-3 py-1.5"
                >
                  <input
                    ref={(el) => {
                      categoryInputs.current[c.name] = el;
                    }}
                    type="radio"
                    name="category"
                    value={c.name}
                    checked={category === c.name}
                    onChange={() => setCategory(c.name)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      void save();
                    }}
                    className="size-5"
                  />
                  <span>
                    {c.name} <span className="note block">{c.when}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            {error && (
              <p role="alert" className="appear mb-2 text-red-ink">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="pill pill-fill pill-lg w-full"
            >
              저장
            </button>
            <p role="status" className="mt-2 min-h-6">
              {last && !error && (
                <span key={last.id} className="appear">
                  {`저장했습니다 · ${MISTAKE_SOURCE_LABEL[last.source]}${last.ref ? ` ${last.ref}` : ""} · ${last.category}`}
                </span>
              )}
            </p>
            <p>
              <Key>
                Enter 는 다음 칸으로 갑니다. 선택지의 빈 줄에서는 고른 답으로, 분류나 끝 번호에서는 저장하고 문항
                번호로 갑니다.
              </Key>
            </p>
          </div>
        </div>

        {saved.length > 0 && (
          <section className="mt-8">
            <h2 className="text-[20px]">방금 적은 오답 {saved.length}건</h2>
            <ul>
              {saved.map((m) => (
                <li key={m.id} className="rule row-in py-3">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {MISTAKE_SOURCE_LABEL[m.source]} {m.ref}
                    <Badge>{m.category}</Badge>
                    <span className="note ml-auto tabular-nums">{m.study_day}</span>
                  </p>
                  <p className="mt-1 font-normal">
                    {m.why ?? m.answer ?? (splitChoices(m.question).join(" / ") || m.chosen)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Shell>
  );
}

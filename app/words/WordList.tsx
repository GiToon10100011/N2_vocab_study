"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { WordEditDialog } from "../WordEditDialog";
import { Badge, Chip, Shell, shortDay } from "../ui";
import { searchWordsAction } from "@/lib/actions/words";
import { isWeak, stageLabel } from "@/lib/srs";
import type { StudyDayGroup, Word } from "@/lib/types";
import type { WordFlag, WordStatus } from "@/lib/queries";

const STATUS: { key: WordStatus; label: string }[] = [
  { key: "new", label: "신규" },
  { key: "learning", label: "학습중" },
  { key: "review", label: "복습중" },
  { key: "stable", label: "안정" },
];

const FLAGS: { key: WordFlag; label: string }[] = [
  { key: "wrong", label: "오답노트" },
  { key: "weak", label: "취약" },
  { key: "suspended", label: "보류함" },
];

export function WordList({
  initial,
  initialTotal,
  days,
  initialFlag,
}: {
  initial: Word[];
  initialTotal: number;
  days: StudyDayGroup[];
  initialFlag: WordFlag;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<WordStatus>("all");
  const [flag, setFlag] = useState<WordFlag>(initialFlag);
  const [day, setDay] = useState("");
  const [rows, setRows] = useState<Word[]>(initial);
  const [total, setTotal] = useState(initialTotal);
  const [editing, setEditing] = useState<Word | null>(null);
  const [pending, startTransition] = useTransition();
  const first = useRef(true);

  const reload = useCallback(() => {
    startTransition(async () => {
      const res = await searchWordsAction({
        q,
        status,
        flag,
        day: day || undefined,
        limit: 300,
      });
      setRows(res.rows);
      setTotal(res.total);
    });
  }, [q, status, flag, day]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(reload, 250);
    return () => clearTimeout(t);
  }, [reload]);

  function removeLocally(id: string) {
    setRows((r) => r.filter((x) => x.id !== id));
    setTotal((t) => Math.max(0, t - 1));
  }

  const quizHref =
    flag === "wrong" ? "/study?filter=wrong" : flag === "weak" ? "/study?filter=weak" : null;

  return (
    <Shell
      title={<>단어 <span className="tabular-nums pc:block">{total.toLocaleString("ko-KR")}개</span></>}
      current="/words"
      links={[
        { href: "/add", label: "추가" },
        { href: "/", label: "홈으로" },
      ]}
    >
      <div className="flex flex-col gap-2.5 px-5 pt-4 pc:px-0 pc:pt-0">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="단어 검색"
          placeholder="한자, 읽기, 뜻으로 검색"
          className="input text-[16px]"
        />

        <div className="flex flex-wrap gap-x-6 gap-y-2.5">
          <div className="flex flex-wrap gap-2">
            {/* 거르기를 모두 푼다. 검색어는 그대로 둔다. */}
            <Chip
              on={flag === "all" && status === "all" && day === ""}
              onClick={() => {
                setFlag("all");
                setStatus("all");
                setDay("");
              }}
            >
              전체
            </Chip>
            {FLAGS.map((f) => (
              <Chip key={f.key} on={flag === f.key} onClick={() => setFlag(flag === f.key ? "all" : f.key)}>
                {f.label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {STATUS.map((s) => (
              <Chip
                key={s.key}
                on={status === s.key}
                onClick={() => setStatus(status === s.key ? "all" : s.key)}
              >
                {s.label}
              </Chip>
            ))}
          </div>
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            aria-label="학습일로 거르기"
            className="input select h-11 w-auto pl-4 text-[16px]"
          >
            <option value="">모든 학습일</option>
            {[...days].reverse().map((d) => (
              <option key={d.study_day} value={d.study_day}>
                {d.dayIndex}일차 ({d.study_day})
              </option>
            ))}
          </select>
        </div>

        {quizHref && total > 0 && (
          <div>
            <Link href={quizHref} className="pill pill-fill w-full pc:w-auto">
              이 {total}개로 연습 퀴즈
            </Link>
            <p className="note mt-1.5">복습 주기에는 영향이 없습니다.</p>
          </div>
        )}
      </div>

      <div className="px-5 pt-2 pb-[calc(24px+env(safe-area-inset-bottom))] pc:px-0">
        <div aria-hidden className="word-row rule note hidden pb-2 pc:grid">
          <span>표기</span>
          <span>읽기</span>
          <span>뜻</span>
          <span>틀림</span>
          <span>상태</span>
          <span />
          <span>다음 복습</span>
        </div>
        {rows.length === 0 && (
          <p className="py-10 font-normal">{pending ? "불러오는 중…" : "해당하는 단어가 없습니다."}</p>
        )}
        <ul>
          {rows.map((w) => (
            <WordRow key={w.id} word={w} onEdit={() => setEditing(w)} />
          ))}
        </ul>
      </div>

      {editing && (
        <WordEditDialog
          word={editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setRows((r) => r.map((x) => (x.id === next.id ? next : x)));
            setEditing(null);
          }}
          onDeleted={(w) => {
            removeLocally(w.id);
            setEditing(null);
          }}
        />
      )}
    </Shell>
  );
}

/** 줄 전체가 수정 창을 여는 버튼이다. 삭제는 그 창에만 있다 — 훑다가 잘못 누르지 않게. */
export function WordRow({ word: w, onEdit }: { word: Word; onEdit: () => void }) {
  const answered = w.correct_count + w.wrong_count;

  return (
    <li className="rule">
      <button type="button" onClick={onEdit} className="press word-row">
        <span className="word [grid-area:surface]" lang="ja">
          {w.surface}
        </span>
        {w.surface !== w.reading && (
          <span className="text-[14px] font-normal [grid-area:reading] pc:text-[16px]" lang="ja">
            {w.reading}
          </span>
        )}
        <span className="meaning">{w.meaning_ko}</span>
        <span className="badges">
          {isWeak(w) && <Badge tone="red">취약</Badge>}
          {w.suspended && <Badge>보류</Badge>}
        </span>
        <span className="meta tabular-nums">
          {w.wrong_count > 0 && (
            <span className="[grid-area:wrong]">
              <span className="font-extrabold text-red-ink">
                <span className="pc:sr-only">틀림 </span>
                {w.wrong_count}
              </span>
              {answered > 0 && (
                <span className="font-normal"> ({Math.round((w.correct_count / answered) * 100)}%)</span>
              )}
            </span>
          )}
          <span className="[grid-area:stage]">{stageLabel(w.stage)}</span>
          <span className="[grid-area:next]">
            <span className="sr-only">다음 복습 </span>
            {shortDay(w.next_review)}
          </span>
        </span>
        <span aria-hidden className="hidden text-[14px] [grid-area:edit] pc:inline">
          수정
        </span>
      </button>
    </li>
  );
}

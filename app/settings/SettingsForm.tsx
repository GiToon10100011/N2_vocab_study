"use client";

import { useRef, useState, type ReactNode } from "react";
import { saveSettingsAction } from "@/lib/actions/settings";
import {
  DEFAULT_UNDO_SECONDS,
  MAX_UNDO_SECONDS,
  normalizeUndoSeconds,
} from "@/lib/grade-outbox";
import { TEST_SIZE_MAX, TEST_SIZE_MIN } from "@/lib/typing-test";
import { PROMPT_LABEL } from "@/lib/types";
import type { AppSettings } from "@/lib/types";
import { Shell } from "../ui";

/** 설정 한 줄: 이름과 설명은 왼쪽, 숫자 칸은 오른쪽. */
function Row({ name, hint, children }: { name: string; hint: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-4">
      <span className="min-w-0 flex-1">
        {name}
        <span className="note block">{hint}</span>
      </span>
      {children}
    </label>
  );
}

const NUMBER = "input w-[92px] shrink-0 px-2 text-center tabular-nums";
const CHECK = "note flex min-h-11 items-center gap-2.5";
const H2 = "mt-7 text-[24px] leading-tight";

export function SettingsForm({ initial }: { initial: AppSettings }) {
  const [s, setS] = useState<AppSettings>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  /** 되돌리기 시간 칸에 친 그대로. 상시를 껐을 때 돌아갈 값도 여기서 찾는다. */
  const [undoText, setUndoText] = useState(
    String(initial.undoSeconds || DEFAULT_UNDO_SECONDS),
  );

  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const restoreRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const total = s.weights.s2r + s.weights.s2m + s.weights.r2m || 1;

  async function save() {
    setBusy(true);
    setMsg(null);
    const next = await saveSettingsAction(s);
    setS(next);
    if (next.undoSeconds > 0) setUndoText(String(next.undoSeconds));
    setBusy(false);
    setMsg("저장했습니다.");
  }

  async function runImport(file: File) {
    setImporting(true);
    setImportMsg(null);
    const fd = new FormData();
    fd.set("file", file);
    if (restoreRef.current?.checked) fd.set("restore", "1");
    try {
      const res = await fetch("/api/import", { method: "POST", body: fd });
      const data = (await res.json()) as {
        added: number;
        merged: number;
        restored: number;
        failed: number;
      };
      setImportMsg(
        `${data.added}개 추가, ${data.merged}개 갱신` +
          (data.restored > 0 ? `, ${data.restored}개 진도 복원` : "") +
          (data.failed > 0 ? `, ${data.failed}개 실패` : ""),
      );
    } catch {
      setImportMsg("가져오기에 실패했습니다.");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <Shell title="설정" current="/settings">
      <div className="px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pc:max-w-[640px] pc:px-0 pc:[&>h2:first-child]:mt-0">
        <h2 className={H2}>되돌리기</h2>
        <div className="rule py-3.5">
          <Row
            name="되돌리기 시간(초)"
            hint="채점한 뒤 손을 멈추고 이 시간이 지나면 확정됩니다. 그 전에는 몇 장이든 되돌릴 수 있습니다"
          >
            <input
              type="number"
              min={1}
              max={MAX_UNDO_SECONDS}
              disabled={s.undoSeconds === 0}
              value={s.undoSeconds === 0 ? "" : undoText}
              placeholder="상시"
              onChange={(e) => {
                setUndoText(e.target.value);
                // 지우는 도중의 빈 칸을 0 으로 읽으면 입력하다가 상시로 넘어가 버린다.
                const n = Number(e.target.value);
                if (e.target.value !== "" && n >= 1) {
                  setS({ ...s, undoSeconds: normalizeUndoSeconds(n) });
                }
              }}
              onBlur={() => setUndoText(String(s.undoSeconds))}
              className={NUMBER}
            />
          </Row>
          <label className={CHECK}>
            <input
              type="checkbox"
              checked={s.undoSeconds === 0}
              onChange={(e) => {
                const back = normalizeUndoSeconds(Number(undoText)) || DEFAULT_UNDO_SECONDS;
                setS({ ...s, undoSeconds: e.target.checked ? 0 : back });
                if (!e.target.checked) setUndoText(String(back));
              }}
              className="size-[18px] shrink-0"
            />
            상시 (세션이 끝날 때까지 되돌리기, 채점은 세션을 끝내거나 나갈 때 전송)
          </label>
        </div>

        <h2 className={H2}>하루 분량</h2>
        <div className="rule py-3.5">
          <Row
            name="새 단어 상한"
            hint="하루에 처음 배울 단어 수. 제한을 두지 않으면 그날 등록한 단어가 모두 나옵니다"
          >
            <input
              type="number"
              min={1}
              max={200}
              disabled={s.newLimit === 0}
              value={s.newLimit === 0 ? "" : s.newLimit}
              placeholder="없음"
              onChange={(e) => setS({ ...s, newLimit: Number(e.target.value) })}
              className={NUMBER}
            />
          </Row>
          <label className={CHECK}>
            <input
              type="checkbox"
              checked={s.newLimit === 0}
              onChange={(e) => setS({ ...s, newLimit: e.target.checked ? 0 : 30 })}
              className="size-[18px] shrink-0"
            />
            제한 없음 (그날 등록한 단어를 전부 출제)
          </label>
        </div>
        <div className="rule py-3.5">
          <Row name="복습 상한" hint="밀린 날 세션이 무한정 길어지지 않게">
            <input
              type="number"
              min={10}
              max={1000}
              value={s.reviewLimit}
              onChange={(e) => setS({ ...s, reviewLimit: Number(e.target.value) })}
              className={NUMBER}
            />
          </Row>
        </div>
        <div className="rule py-3.5">
          <Row name="하루 시작 시각" hint={`새벽 ${s.dayStartHour}시 전 학습은 전날로 집계`}>
            <input
              type="number"
              min={0}
              max={12}
              value={s.dayStartHour}
              onChange={(e) => setS({ ...s, dayStartHour: Number(e.target.value) })}
              className={NUMBER}
            />
          </Row>
        </div>

        <h2 className={H2}>실전 테스트</h2>
        <div className="rule py-3.5">
          <Row
            name="문제 수"
            hint="이틀에 한 번 뜨는, 읽기와 뜻을 직접 치는 테스트. 한 번에 20분을 넘기지 않게 조정하세요"
          >
            <input
              type="number"
              min={TEST_SIZE_MIN}
              max={TEST_SIZE_MAX}
              value={s.testSize}
              onChange={(e) => setS({ ...s, testSize: Number(e.target.value) })}
              className={NUMBER}
            />
          </Row>
        </div>

        <h2 className={H2}>출제 비율</h2>
        <p className="note mt-1">통계의 유형별 정답률을 보고 조정하세요.</p>
        <div className="rule py-3">
          {(["s2r", "s2m", "r2m"] as const).map((k) => (
            <label key={k} className="grid min-h-12 grid-cols-[92px_minmax(0,1fr)_48px] items-center gap-3">
              <span className="whitespace-nowrap">{PROMPT_LABEL[k]}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={s.weights[k]}
                onChange={(e) => setS({ ...s, weights: { ...s.weights, [k]: Number(e.target.value) } })}
                className="w-full"
              />
              <span className="text-right tabular-nums">{Math.round((s.weights[k] / total) * 100)}%</span>
            </label>
          ))}
          <p className="note mt-1">
            가나 전용 단어는 항상 뜻 문제로만, 읽기가 겹치는 단어는 읽기 → 뜻을 빼고 출제합니다. 이 비율과
            무관하게 적용되는 규칙입니다.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="pill pill-fill pill-lg mt-5 w-full"
        >
          저장
        </button>
        <p role="status" className="mt-2 min-h-6">
          {msg && <span className="appear">{msg}</span>}
        </p>

        <h2 className={H2}>백업</h2>
        <p className="note mt-1.5 mb-3">
          매일 05:00 에 자동으로 저장소에 백업됩니다. 아래는 지금 당장 파일이 필요할 때 씁니다.
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <a href="/api/export?format=csv" className="pill px-2.5 text-[14px]">
            CSV 내려받기
          </a>
          <a href="/api/export?format=json" className="pill px-2.5 text-[14px]">
            JSON 내려받기
          </a>
        </div>
        <label className={CHECK}>
          <input ref={restoreRef} type="checkbox" className="size-[18px] shrink-0" />
          복원 모드 (백업 CSV 의 복습 진도까지 되돌리기)
        </label>
        {/* 파일 칸은 브라우저마다 모양이 달라 감추고, 이름표를 버튼처럼 쓴다. 키보드 포커스는 이름표에 보인다. */}
        <label className="pill w-full cursor-pointer text-[14px] has-[:disabled]:opacity-30 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            disabled={importing}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void runImport(f);
            }}
            className="sr-only"
          />
          {importing ? "가져오는 중…" : "CSV 가져오기"}
        </label>
        {importMsg && (
          <p role="status" className="appear mt-2">
            {importMsg}
          </p>
        )}
      </div>
    </Shell>
  );
}

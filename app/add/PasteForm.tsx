"use client";

import { useMemo, useState } from "react";
import { bulkAddWordsAction } from "@/lib/actions/words";
import { parsePasted, type ParsedRow } from "@/lib/parse";

const SAMPLE = `環境\tかんきょう\t환경
改善,かいぜん,개선
協力(きょうりょく) 협력
きっかけ\t계기`;

export function PasteForm({
  studyDay,
  onDone,
}: {
  studyDay: string;
  onDone: (added: number) => void;
}) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<ParsedRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const parsed = useMemo(() => rows ?? [], [rows]);
  const valid = parsed.filter((r) => !r.error);
  const broken = parsed.filter((r) => r.error);

  function preview() {
    setResult(null);
    setRows(parsePasted(text));
  }

  async function commit() {
    if (busy || valid.length === 0) return;
    setBusy(true);
    const res = await bulkAddWordsAction(
      valid.map((r) => ({
        surface: r.surface,
        reading: r.reading,
        meaning_ko: r.meaning_ko,
      })),
      studyDay,
    );
    setBusy(false);
    setResult(
      `${res.added}개 추가` +
        (res.merged > 0 ? `, ${res.merged}개는 이미 있어 뜻만 갱신` : "") +
        (res.failed > 0 ? `, ${res.failed}개 실패` : ""),
    );
    setText("");
    setRows(null);
    onDone(res.added + res.merged);
  }

  function edit(i: number, key: keyof ParsedRow, value: string) {
    setRows((prev) => {
      if (!prev) return prev;
      const next = [...prev];
      const row = { ...next[i], [key]: value };
      // 고치면 오류 표시를 다시 계산한다
      const reparsed = parsePasted(`${row.surface}\t${row.reading}\t${row.meaning_ko}`)[0];
      next[i] = { ...row, error: reparsed?.error ?? "칸을 나눌 수 없습니다" };
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-3.5 pt-5">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={8}
        aria-label="붙여넣을 단어"
        aria-describedby="paste-help"
        placeholder={SAMPLE}
        spellCheck={false}
        className="input h-auto rounded-[20px] py-3 text-[16px] font-normal"
      />
      <p id="paste-help" className="note">
        한 줄에 한 단어씩, 탭 / 쉼표 / 슬래시 / 2칸 이상 공백으로 나눕니다. 읽기는 로마자로 써도 됩니다. 표기가
        가나뿐이면 읽기를 생략할 수 있습니다.
      </p>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={preview}
          disabled={text.trim().length === 0}
          className={`pill ${valid.length > 0 ? "" : "flex-1"}`}
        >
          미리보기
        </button>
        {valid.length > 0 && (
          <button
            type="button"
            onClick={() => void commit()}
            disabled={busy}
            className="pill pill-fill flex-1"
          >
            {busy ? "저장 중…" : `${valid.length}개 저장`}
          </button>
        )}
      </div>

      {result && <p role="status" className="appear">{result}</p>}

      {rows && rows.length > 0 && (
        <ul>
          <li aria-hidden className="rule note grid grid-cols-3 gap-2 pb-1">
            <span>표기</span>
            <span>읽기</span>
            <span>뜻</span>
          </li>
          {rows.map((r, i) => (
            <li key={i} className="rule py-1">
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={r.surface}
                  onChange={(e) => edit(i, "surface", e.target.value)}
                  aria-label={`${i + 1}번째 줄 표기`}
                  lang="ja"
                  className="h-11 min-w-0 text-[16px]"
                />
                <input
                  value={r.reading}
                  onChange={(e) => edit(i, "reading", e.target.value)}
                  aria-label={`${i + 1}번째 줄 읽기`}
                  lang="ja"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="h-11 min-w-0 text-[16px]"
                />
                <input
                  value={r.meaning_ko}
                  onChange={(e) => edit(i, "meaning_ko", e.target.value)}
                  aria-label={`${i + 1}번째 줄 뜻`}
                  lang="ko"
                  className="h-11 min-w-0 text-[16px]"
                />
              </div>
              {r.error && <p className="pb-2 text-[14px] text-red-ink">{r.error}</p>}
            </li>
          ))}
        </ul>
      )}

      {broken.length > 0 && (
        <p className="note">
          {broken.length}개 줄은 아직 저장되지 않습니다. 위에서 고치면 바로 반영됩니다.
        </p>
      )}
    </div>
  );
}

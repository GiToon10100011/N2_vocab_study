import Link from "next/link";
import type { ReactNode } from "react";
import { addDays, studyDate } from "@/lib/srs";

const MENU = [
  { href: "/", label: "홈으로" },
  { href: "/add", label: "단어 추가" },
  { href: "/mistakes/new", label: "오답 기록" },
  { href: "/words", label: "단어 목록" },
  { href: "/stats", label: "통계" },
  { href: "/settings", label: "설정" },
];

/** '2027-01-03' → 「1/3」. 올해가 아니면 연도까지 적는다. */
export function shortDay(ymd: string, today: string = studyDate()): string {
  const [y, m, d] = ymd.split("-");
  const short = `${Number(m)}/${Number(d)}`;
  return y === today.slice(0, 4) ? short : `${y}/${short}`;
}

/** 상태를 알리는 작은 알약. 강조색은 테두리에만 쓴다. */
export function Badge({ tone, children }: { tone?: "red" | "gold"; children: ReactNode }) {
  return <span className={`badge ${tone ? `badge-${tone}` : ""}`}>{children}</span>;
}

/** 켜고 끄는 알약. 켜지면 글자색으로 채워진다. */
export function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="chip">
      {children}
    </button>
  );
}

/** 단축키 안내. 마우스가 있는 기기에서만 보인다(app/globals.css 의 .key). */
export function Key({ children }: { children: ReactNode }) {
  return <span className="key">{children}</span>;
}

/** 이름이 붙은 입력칸. 길어질 수 있는 안내는 label 밖에 두고 aria-describedby 로 잇는다 — 안에 두면 칸의 이름이 된다. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span>
        {label}
        {hint && <span className="note"> {hint}</span>}
      </span>
      {children}
    </label>
  );
}

/** 학습일 고르기: 날짜 칸과 「오늘」 「어제」. */
export function DayPicker({
  value,
  today,
  onChange,
}: {
  value: string;
  today: string;
  onChange: (day: string) => void;
}) {
  const yesterday = addDays(today, -1);
  return (
    <div className="flex items-center gap-2">
      <input
        type="date"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        aria-label="학습일"
        className="input h-11 flex-1 px-4 text-[16px]"
      />
      <Chip on={value === today} onClick={() => onChange(today)}>
        오늘
      </Chip>
      <Chip on={value === yesterday} onClick={() => onChange(yesterday)}>
        어제
      </Chip>
    </div>
  );
}

/** 단어 한 줄: 표기 · 읽기 · 뜻. 가나뿐인 단어는 같은 글자를 두 번 쓰지 않는다. */
export function WordLine({
  surface,
  reading,
  meaning,
  children,
}: {
  surface: string;
  reading: string;
  meaning: string;
  children?: ReactNode;
}) {
  return (
    <li className="rule py-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="word" lang="ja">
          {surface}
        </span>
        {surface !== reading && (
          <span className="font-normal" lang="ja">
            {reading}
          </span>
        )}
        <span className="ml-auto text-right">{meaning}</span>
      </div>
      {children}
    </li>
  );
}

/** 화면 전체가 검은 안내 판: 시작 화면, 빈 화면, 로그인. 휴대폰은 내용을 아래에, PC 는 가운데에 둔다. */
export function Plate({ top, children }: { top?: ReactNode; children: ReactNode }) {
  return (
    <main className="on-black flex min-h-dvh flex-col px-5 pt-4 pb-[calc(24px+env(safe-area-inset-bottom))] pc:px-12 pc:py-8">
      {top}
      <div className="mt-auto w-full pt-10 pc:my-auto pc:max-w-[560px]">{children}</div>
    </main>
  );
}

/**
 * 목록과 입력 화면의 틀. 휴대폰은 위쪽 검은 제목 띠, PC 는 왼쪽 검은 칸에 제목과 전체 메뉴.
 * current: 지금 화면의 주소. 메뉴에서 뺀다.
 */
export function Shell({
  title,
  current,
  links = [{ href: "/", label: "홈으로" }],
  children,
}: {
  title: ReactNode;
  current?: string;
  links?: { href: string; label: string }[];
  children: ReactNode;
}) {
  return (
    <main className="pc:flex pc:min-h-dvh">
      <header className="on-black flex items-end justify-between gap-4 px-5 pt-5 pb-[22px] pc:sticky pc:top-0 pc:h-dvh pc:w-[300px] pc:shrink-0 pc:flex-col pc:items-start pc:justify-start pc:gap-8 pc:overflow-y-auto pc:p-8">
        <h1 className="title">{title}</h1>
        <nav className="-mb-2 flex shrink-0 gap-[18px] pc:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-btn">
              {l.label}
            </Link>
          ))}
        </nav>
        <nav aria-label="메뉴" className="hidden flex-col pc:flex">
          {MENU.filter((m) => m.href !== current).map((m) => (
            <Link key={m.href} href={m.href} className="text-btn text-[20px]">
              {m.label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="min-w-0 pc:flex-1 pc:px-10 pc:py-8">{children}</div>
    </main>
  );
}

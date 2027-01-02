import Link from "next/link";
import { SetupNotice } from "../SetupNotice";
import { Shell } from "../ui";
import { fetchPeriodStats, fetchTypeStats, fetchWeakTotal, fetchWrongTotal } from "@/lib/queries";
import { addDays, studyDayStart } from "@/lib/srs";
import { getSettingsAndToday } from "@/lib/settings";
import { PROMPT_LABEL, type PromptType } from "@/lib/types";

export const dynamic = "force-dynamic";

const ALL_TIME = "1970-01-01T00:00:00Z";

const count = (n: number) => n.toLocaleString("ko-KR");

function pct(n: number | null): string {
  return n === null ? "—" : `${Math.round(n * 100)}%`;
}

export default async function StatsPage() {
  let today: string, dayStartHour: number;
  let todayStats, weekStats, allStats, typeWeek, typeAll, weak, wrong;

  try {
    const s = await getSettingsAndToday();
    today = s.today;
    dayStartHour = s.settings.dayStartHour;
    const todayStart = studyDayStart(today, undefined, dayStartHour).toISOString();
    const weekStart = studyDayStart(addDays(today, -6), undefined, dayStartHour).toISOString();

    [todayStats, weekStats, allStats, typeWeek, typeAll, weak, wrong] = await Promise.all([
      fetchPeriodStats(todayStart),
      fetchPeriodStats(weekStart),
      fetchPeriodStats(ALL_TIME),
      fetchTypeStats(weekStart),
      fetchTypeStats(ALL_TIME),
      fetchWeakTotal(),
      fetchWrongTotal(),
    ]);
  } catch (err) {
    return <SetupNotice message={err instanceof Error ? err.message : String(err)} />;
  }

  const cols = [
    { label: "오늘", s: todayStats },
    { label: "최근 7일", s: weekStats },
    { label: "전체", s: allStats },
  ];

  const byType = (rows: typeof typeWeek) =>
    Object.fromEntries(rows.map((r) => [r.prompt_type, r])) as Record<
      PromptType,
      (typeof typeWeek)[number] | undefined
    >;
  const week = byType(typeWeek);
  const all = byType(typeAll);

  const rate = (r: { correct: number; total: number } | undefined) =>
    r ? (
      <>
        {Math.round((r.correct / r.total) * 100)}% <span className="note">({count(r.total)})</span>
      </>
    ) : (
      "—"
    );

  return (
    <Shell title="통계" current="/stats">
      <div className="px-5 pt-3 pb-[calc(24px+env(safe-area-inset-bottom))] pc:max-w-[640px] pc:px-0 pc:pt-0">
        <table className="stats">
          <thead>
            <tr>
              <td />
              {cols.map((c) => (
                <th key={c.label} scope="col">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-[24px]">
            <tr>
              <th scope="row">신규</th>
              {cols.map((c) => (
                <td key={c.label}>{count(c.s.newCount)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">복습</th>
              {cols.map((c) => (
                <td key={c.label}>{count(c.s.reviewCount)}</td>
              ))}
            </tr>
            <tr>
              <th scope="row">정답률</th>
              {cols.map((c) => (
                <td key={c.label}>{pct(c.s.accuracy)}</td>
              ))}
            </tr>
          </tbody>
        </table>

        <h2 className="mt-7 text-[20px]">유형별 정답률</h2>
        <p className="note">한자 → 읽기가 유독 낮으면 설정에서 그 비중을 올리세요.</p>
        <table className="stats">
          <thead>
            <tr>
              <th scope="col">유형</th>
              <th scope="col">최근 7일</th>
              <th scope="col">전체</th>
            </tr>
          </thead>
          <tbody className="text-[20px]">
            {(["s2r", "s2m", "r2m"] as PromptType[]).map((t) => (
              <tr key={t}>
                <th scope="row">{PROMPT_LABEL[t]}</th>
                <td>{rate(week[t])}</td>
                <td>{rate(all[t])}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          {[
            { href: "/words?filter=wrong", label: "오답노트", n: wrong },
            { href: "/words?filter=weak", label: "취약 단어", n: weak },
          ].map((l) => (
            <Link key={l.href} href={l.href} className="press rounded-[13px] border-2 px-5 py-4">
              <span className="press-label block">{l.label}</span>
              <span className="text-[40px] leading-tight tabular-nums">{count(l.n)}개</span>
            </Link>
          ))}
        </div>

        <p className="note mt-6">
          복습 횟수와 정답률에는 연습 퀴즈도 포함됩니다. 학습 카드와 세션 내 재시도는 제외됩니다.
        </p>
      </div>
    </Shell>
  );
}

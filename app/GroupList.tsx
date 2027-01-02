import Link from "next/link";
import type { StudyDayGroup } from "@/lib/types";
import { Badge } from "./ui";

function shortDate(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${Number(m)}/${Number(d)}`;
}

function QuizLink({ from, to, label }: { from: string; to: string; label: string }) {
  return (
    <Link
      href={`/study?from=${from}&to=${to}&label=${encodeURIComponent(label)}`}
      aria-label={`${label} 연습`}
      className="pill pill-sm ml-auto"
    >
      연습
    </Link>
  );
}

/** SRS 주기상 오늘 이 그룹에서 몇 개가 걸려 있는지. 주기를 눈으로 체감하게 해준다. */
function DueBadge({ due, isNew }: { due: number; isNew: number }) {
  if (due === 0 && isNew === 0) return null;
  return (
    <Badge tone="gold">
      오늘 {[isNew > 0 && `신규 ${isNew}`, due > 0 && `복습 ${due}`].filter(Boolean).join(", ")}
    </Badge>
  );
}

/**
 * 일차/주차 목록. 아무 때나 눌러서 그 그룹만 퀴즈로 돌릴 수 있다.
 * 이 퀴즈는 순서만 매번 섞이고 복습 주기에는 영향을 주지 않는다.
 */
export function GroupList({ days }: { days: StudyDayGroup[] }) {
  if (days.length === 0) return null;

  const weeks = new Map<number, StudyDayGroup[]>();
  for (const d of days) {
    const list = weeks.get(d.weekIndex) ?? [];
    list.push(d);
    weeks.set(d.weekIndex, list);
  }

  return (
    <section className="rise rise-4 mt-6">
      <h2 className="text-[20px]">연습 퀴즈</h2>
      <p className="note">순서만 매번 섞이고 복습 주기에는 반영되지 않습니다.</p>

      {[...weeks.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([week, list]) => {
          const total = list.reduce((sum, d) => sum + d.total, 0);
          const from = list[0].study_day;
          const to = list[list.length - 1].study_day;
          return (
            <ul key={week} className="mb-4">
              <li className="rule flex min-h-[60px] items-center gap-2.5">
                <span className="text-[24px] tabular-nums">{week}주차</span>
                <span className="note tabular-nums">{total}개</span>
                <DueBadge
                  due={list.reduce((n, d) => n + d.dueToday, 0)}
                  isNew={list.reduce((n, d) => n + d.newCount, 0)}
                />
                <QuizLink from={from} to={to} label={`${week}주차`} />
              </li>
              {[...list].reverse().map((d) => (
                <li key={d.study_day} className="rule flex min-h-[60px] items-center gap-2.5">
                  <span className="text-[20px] whitespace-nowrap tabular-nums">{d.dayIndex}일차</span>
                  <span className="note tabular-nums">
                    {shortDate(d.study_day)}, {d.total}개
                  </span>
                  <DueBadge due={d.dueToday} isNew={d.newCount} />
                  <QuizLink from={d.study_day} to={d.study_day} label={`${d.dayIndex}일차`} />
                </li>
              ))}
            </ul>
          );
        })}
    </section>
  );
}

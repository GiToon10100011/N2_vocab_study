import Link from "next/link";
import { HomeKeys } from "./HomeKeys";
import { SetupNotice } from "./SetupNotice";
import { BackupWarning } from "./BackupWarning";
import { GroupList } from "./GroupList";
import { HomeMain } from "./HomeMain";
import { Badge, Key } from "./ui";
import {
  fetchPeriodStats,
  fetchStudyDays,
  fetchTodayCounts,
  fetchWeakTotal,
  fetchWrongTotal,
} from "@/lib/queries";
import { addDays, studyDayStart } from "@/lib/srs";
import { getSettingsAndToday } from "@/lib/settings";
import { loadTestOverview } from "@/lib/typing-test-load";

export const dynamic = "force-dynamic";

function formatKoreanDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = ["일", "월", "화", "수", "목", "금", "토"][
    new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  ];
  return `${m}월 ${d}일 (${dow})`;
}

export default async function HomePage() {
  let today: string;
  let newLimit: number;
  let lastBackupAt: string | null;
  let counts, week, weakTotal, days, wrongTotal, testOverview;
  try {
    const s = await getSettingsAndToday();
    today = s.today;
    newLimit = s.settings.newLimit;
    lastBackupAt = s.settings.lastBackupAt;
    [counts, week, weakTotal, days, wrongTotal, testOverview] = await Promise.all([
      fetchTodayCounts(today),
      fetchPeriodStats(studyDayStart(addDays(today, -6)).toISOString()),
      fetchWeakTotal(),
      fetchStudyDays(today),
      fetchWrongTotal(),
      loadTestOverview(today, s.settings),
    ]);
  } catch (err) {
    return <SetupNotice message={err instanceof Error ? err.message : String(err)} />;
  }

  const newToday = newLimit > 0 ? Math.min(counts.newCount, newLimit) : counts.newCount;
  const total = newToday + counts.reviewCount;
  // "아직 단어가 없음"과 "오늘 할 일을 끝냄"은 완전히 다른 상태다.
  const empty = counts.totalWords === 0;
  const done = !empty && total === 0;

  return (
    <HomeMain>
      {!done && <HomeKeys href="/study" />}

      <section className="on-black flex flex-col px-5 pt-7 pb-6 pc:px-12 pc:py-8">
        <p className="pc:text-[20px]">{formatKoreanDate(today)}</p>

        {empty ? (
          <>
            <h1 className="title rise rise-lead mt-11 pc:mt-auto pc:text-[80px]">아직 단어가 없습니다</h1>
            <p className="rise rise-2 mt-4 mb-7 font-normal leading-[1.7]">
              단어를 등록하면 여기에 오늘 공부할 것이 표시됩니다.
            </p>
            <Link href="/add" className="pill pill-fill pill-lg pc:self-start pc:px-12">
              단어 추가하기
            </Link>
          </>
        ) : done ? (
          <>
            <h1 className="rise rise-lead mt-11 text-[65px] leading-[1.05] pc:mt-auto pc:text-[104px]">
              오늘의
              <br />
              학습 완료
            </h1>
            <p className="rise rise-2 mt-[18px] text-[20px] pc:text-[24px]">등록된 단어 {counts.totalWords}개</p>
          </>
        ) : (
          <>
            <h1 className="display rise rise-lead mt-11 tabular-nums pc:mt-auto pc:text-[128px]">
              오늘
              <br />
              <span data-testid="today-count">{total}</span>개
            </h1>
            <p className="rise rise-2 mt-[18px] mb-[26px] text-[20px] leading-tight tabular-nums pc:mt-6 pc:mb-10 pc:text-[24px]">
              신규 {newToday}, 복습 {counts.reviewCount}, 취약 {counts.weakCount}
            </p>
            <div className="flex items-center gap-5">
              <Link href="/study" className="pill pill-fill pill-lg flex-1 pc:flex-none pc:basis-[280px]">
                시작 <Key>Enter</Key>
              </Link>
              {newToday > 0 && counts.reviewCount > 0 && (
                <Link href="/study?skipNew=1" className="text-btn pc:text-[16px]">
                  신규 건너뛰기
                </Link>
              )}
            </div>
          </>
        )}

        <BackupWarning lastBackupAt={lastBackupAt} />
      </section>

      <div className="px-5 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))] pc:px-10 pc:py-8">
        {/* 매일 복습과 따로 이틀에 한 번 뜨는 실전 테스트. 낼 때가 아니면 줄이 없다.
            「시작」 이라는 말을 쓰지 않는다. 학습 시작 링크와 이름이 겹쳐 둘을 구별하지 못한다. */}
        {(testOverview.kind === "due" || testOverview.kind === "active") && (
          <Link href="/test" className="press rule rise rise-2 flex min-h-[60px] items-center gap-2.5 text-[24px]">
            <span className="press-label">실전 테스트</span>
            <span className="ml-auto tabular-nums">
              {testOverview.kind === "due" ? `${testOverview.count}문제` : `남은 ${testOverview.remaining}문제`}
            </span>
          </Link>
        )}

        {wrongTotal > 0 && (
          <Link href="/words?filter=wrong" className="press rule rise rise-3 flex min-h-[60px] items-center gap-2.5 text-[24px]">
            <span className="press-label">오답노트</span>
            {weakTotal > 0 && <Badge tone="red">취약 {weakTotal}</Badge>}
            <span className="ml-auto tabular-nums">{wrongTotal}개</span>
          </Link>
        )}

        <GroupList days={days} />

        <section className="mt-[18px] tabular-nums">
          최근 7일 신규 {week.newCount}, 복습 {week.reviewCount}, 정답률{" "}
          {week.accuracy === null ? "없음" : `${Math.round(week.accuracy * 100)}%`}
        </section>

        <nav className="mt-auto flex flex-wrap justify-between gap-x-4 pt-8">
          <Link href="/add" className="text-btn">
            단어 추가
          </Link>
          <Link href="/mistakes/new" className="text-btn">
            오답 기록
          </Link>
          <Link href="/words" className="text-btn">
            단어 목록
          </Link>
          <Link href="/stats" className="text-btn">
            통계
          </Link>
          <Link href="/settings" className="text-btn">
            설정
          </Link>
        </nav>
      </div>
    </HomeMain>
  );
}

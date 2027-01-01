import Link from "next/link";
import { SetupNotice } from "../SetupNotice";
import { Plate } from "../ui";
import { TestSession } from "./TestSession";
import { startTypingTestAction } from "@/lib/actions/typing-test";
import { getSettingsAndToday } from "@/lib/settings";
import {
  loadTestOverview,
  loadTestSession,
  type TestOverview,
  type TestSessionData,
} from "@/lib/typing-test-load";

export const dynamic = "force-dynamic";

const home = (
  <Link href="/" className="text-btn self-start">
    홈으로
  </Link>
);

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Plate top={home}>
      <p className="title">{title}</p>
      <p className="mt-5 font-normal leading-[1.7]">{children}</p>
    </Plate>
  );
}

export default async function TestPage() {
  let overview: TestOverview;
  let session: TestSessionData | null = null;
  try {
    const { settings, today } = await getSettingsAndToday();
    overview = await loadTestOverview(today, settings);
    if (overview.kind === "active") session = await loadTestSession(overview.testDay);
  } catch (err) {
    return <SetupNotice message={err instanceof Error ? err.message : String(err)} />;
  }

  if (overview.kind === "active" && session) {
    return (
      <TestSession
        testDay={session.testDay}
        questions={session.questions}
        answered={session.answered}
      />
    );
  }

  if (overview.kind === "due") {
    return (
      <Plate top={home}>
        <p className="rise text-[24px] leading-tight">실전 테스트</p>
        <p className="display rise rise-lead mt-2 tabular-nums">{overview.count}문제</p>
        <p className="rise rise-2 mt-6 font-normal leading-[1.7]">
          한자를 보고 읽기를 가나로, 이어서 뜻을 한국어로 직접 쳐서 답합니다. 읽기는 한 글자라도 다르면
          오답이고 뜻은 비슷하면 부분 점수를 받습니다. 틀린 단어는 내일 다시 복습합니다.
        </p>
        {/* 문항은 이 버튼으로만 만든다. 화면을 그리는 것만으로는 테스트가 생기지 않는다. */}
        <form action={startTypingTestAction} className="mt-12">
          <button type="submit" className="pill pill-fill pill-lg w-full">
            시작
          </button>
        </form>
      </Plate>
    );
  }

  if (overview.kind === "wait") {
    return (
      <Message title="오늘은 실전 테스트가 없습니다">
        다음 실전 테스트는 {overview.nextDay} 부터입니다.
      </Message>
    );
  }

  return (
    <Message title="지금 낼 수 있는 단어가 없습니다">
      한자가 있는 단어를 복습한 뒤에 테스트가 열립니다. 오늘 처음 배운 단어는 내일부터 나옵니다.
    </Message>
  );
}

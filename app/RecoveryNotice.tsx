import Link from "next/link";
import { Plate } from "./ui";

/** 지난 세션의 채점을 서버에 반영하는 동안, 그리고 반영하지 못했을 때 카드 대신 보여준다. */
export function RecoveryNotice({
  failed,
  onRetry,
  onSkip,
}: {
  /** 반영하지 못한 채점 수. null 이면 아직 보내는 중이다. */
  failed: number | null;
  onRetry: () => void;
  onSkip: () => void;
}) {
  return (
    <Plate>
      {failed === null ? (
        <p role="status" className="text-[24px] leading-snug">
          지난 세션의 채점을 반영하는 중입니다…
        </p>
      ) : (
        <>
          <p className="text-[28px] leading-snug">
            지난 세션의 채점 {failed}건을 아직 반영하지 못했습니다
          </p>
          <p className="mt-4 font-normal leading-[1.7]">
            채점은 이 기기에 남아 있습니다. 반영하기 전에 시작하면 이미 푼 카드가 다시 나올 수
            있습니다.
          </p>
          <div className="mt-8 flex flex-wrap gap-2.5">
            <button type="button" onClick={onRetry} className="pill pill-fill pill-lg flex-1">
              다시 시도
            </button>
            <button type="button" onClick={onSkip} className="pill pill-lg flex-1">
              그대로 시작
            </button>
          </div>
          <Link href="/" className="text-btn mt-4">
            홈으로
          </Link>
        </>
      )}
    </Plate>
  );
}

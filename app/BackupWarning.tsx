import { diffDays, studyDate } from "@/lib/srs";

/** 백업이 이 일수를 넘게 멈춰 있으면 경고한다. */
const STALE_DAYS = 2;

/**
 * 자동 백업이 조용히 멈춘 것을 앱에서 알아채기 위한 배너.
 * 실제로 GitHub Actions 가 3일간 실패하는 동안 앱에는 아무 표시도 없었다.
 */
export function BackupWarning({ lastBackupAt }: { lastBackupAt: string | null }) {
  const today = studyDate();
  const days = lastBackupAt ? diffDays(today, lastBackupAt.slice(0, 10)) : null;

  if (days !== null && days <= STALE_DAYS) return null;

  return (
    <div className="mt-6 rounded-[13px] border-2 border-gold px-[18px] py-3.5 text-gold">
      <p>자동 백업이 멈춰 있습니다</p>
      <p className="note">
        {days === null ? "백업 기록이 없습니다." : `마지막 백업 ${days}일 전.`} GitHub Actions 의 「데이터
        백업」 실행 기록을 확인하세요.
      </p>
    </div>
  );
}

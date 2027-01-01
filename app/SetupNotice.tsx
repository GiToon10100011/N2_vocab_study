import { Plate } from "./ui";

export function SetupNotice({ message }: { message: string }) {
  return (
    <Plate>
      <h1 className="title">설정이 필요합니다</h1>
      <p className="mt-5 font-normal">데이터베이스에 연결하지 못했습니다. 아래를 확인하세요.</p>
      <ol className="mt-6 list-decimal space-y-2 pl-5 font-normal leading-[1.7]">
        <li>
          <a href="https://console.neon.tech" className="underline" target="_blank" rel="noreferrer">
            Neon 콘솔
          </a>
          에서 프로젝트를 만들고 <b>Pooled connection</b> 문자열을 복사합니다.
        </li>
        <li>
          프로젝트 루트에 <code>.env.local</code> 을 만들고 <code>.env.example</code> 의 항목을 채웁니다.
        </li>
        <li>
          Neon SQL Editor 에 <code>db/schema.sql</code> 내용을 붙여넣어 실행합니다.
        </li>
        <li>개발 서버를 재시작합니다.</li>
      </ol>
      <pre className="mt-6 rounded-[13px] border-2 p-4 text-[14px] font-normal whitespace-pre-wrap">{message}</pre>
    </Plate>
  );
}

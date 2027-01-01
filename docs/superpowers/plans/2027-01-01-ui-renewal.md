# UI 리뉴얼 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 승인된 B안 「검은 질문, 흰 답」을 앱의 모든 화면에 옮긴다. 학습 · 채점 · 저장 규칙은 바꾸지 않는다.

**Architecture:** 공통 모양은 `app/globals.css` 의 클래스와 `app/ui.tsx` 의 작은 컴포넌트에 둔다. 면의 색은 `.on-black` / `.on-white` 가 `--fg` · `--bg` 를 바꾸고, 안의 조각은 그 둘만 쓴다. 화면을 하나씩 옮기는 동안 옛 색 변수를 같이 두고, 마지막 작업에서 지운다.

**Tech Stack:** Next 16.3.4 (App Router), React 19.2.8, Tailwind 4, vitest, Playwright (격리 DB `n2v_e2e`).

**Spec:** `docs/superpowers/specs/2027-01-01-ui-renewal-design.md`. 시안의 정확한 값은 `~/.claude/handoffs/N2_vocab-design/build-b.mjs` 의 `F-*` 화면. 실행자는 셋을 같이 읽는다.

## Global Constraints

- `CLAUDE.md` 절대 규칙 1~8. 특히 3: 정답은 공개 전까지 DOM 에 렌더하지 않는다.
- 이벤트 처리, 상태, 서버 호출 코드는 작업에 적힌 것 말고는 고치지 않는다. 바꾸는 것은 마크업과 클래스다.
- 채점 버튼은 「알았음」이 왼쪽이다.
- 색은 `#000` `#fff` `#fe2f2f` `#d90f0f` `#d7b73b` 만. 그림자, 그라데이션 없음. 움직임은 Task 10 의 것만.
- 휴대폰의 입력칸, 선택 목록, 날짜 칸은 글자 16px 이상. 누르는 것은 44px 이상.
- 시안에 없는 안내 · 오류 문구는 지금 그대로 둔다. 시안에서 빠진 정보를 지우지 않는다.
- Next 코드를 쓰기 전에 `node_modules/next/dist/docs/` 의 해당 문서를 본다.
- `npm run test:db` · `npm run db:migrate` 는 돌리지 않는다(운영 DB). E2E 는 동시에 하나만.
- 작업은 `ui-renewal` 브랜치에서 한다. push 와 main 병합은 사용자 승인 뒤에만.
- 커밋 메시지는 한국어 한 문장, attribution 없음. 공개 저장소이므로 개인 정보 없음.

## Review Focus

1. **긴 단어** (「問い合わせる」, 「ちゅうしょうてきだ」, 뜻 22자). 기대: 칸을 넘지 않고 채점 버튼이 가려지지 않는다. → Task 2
2. **짧은 화면** (사파리 주소창이 보이는 390×664, 가로 844×390). 기대: 글자가 겹치지 않고, 넘치면 스크롤로 버튼에 닿는다. → Task 2
3. **휴대폰에서 작은 입력칸을 누름.** 기대: 사파리가 확대하지 않도록 모두 16px 이상. → Task 9
4. **분류를 고르지 않고 Enter.** 기대: 저장되지 않고 「분류를 골라주세요.」가 나온다. 화살표로 고르고 Enter 로 저장된다. → Task 7
5. **어두운 모드 기기.** 기대: 배경, 입력칸, 선택 목록이 밝은 모드와 같은 색. → Task 9

## 파일 지도

| 파일 | 책임 |
|---|---|
| `app/globals.css` | 색, 글꼴, `.on-black` `.on-white`, `.pill` `.chip` `.badge` `.input` `.rule` `.text-btn`, 학습 · 테스트 화면 배치 |
| `app/ui.tsx` (새) | `Shell` `Badge` `Chip` `Key` |
| `app/study/CardFace.tsx` | `CardStage`(한자 · 읽기 칸), `CardAnswer`(뜻 자리) |
| `e2e/design.spec.ts` (새) | 자리 고정, 넘침, 16px, 어두운 모드 |
| `app/design.test.ts` (새) | 옛 색 이름과 금지된 클래스가 남지 않았는지 |
| 나머지 화면 파일 | 마크업만 교체 |

화면을 눈으로 볼 때는 스크래치패드의 일회용 Playwright 설정(격리 DB, 저장소 설정을 import)으로 390×844 와 1280×800 을 찍어 같은 이름의 시안과 나란히 본다. 이 설정은 커밋하지 않는다.

---

### Task 1: 공통 조각

**Files:** Modify `app/globals.css`, `app/layout.tsx`, `app/manifest.ts`, `scripts/make-icons.mjs`, `public/sw.js` · Create `app/ui.tsx`, `app/ui.test.tsx` · 생성물 `public/*.png`

**Interfaces — Produces:**
- CSS 변형: `pc:`(`min-width: 900px`), `keys:`(`hover: hover` 이고 `pointer: fine`)
- CSS 클래스: `.on-black` `.on-white`(배경과 글자색 포함), `.pill`(외곽선) `.pill-fill`(`--fg` 채움) `.pill-lg`(64px, pc 72px), `.chip`(`aria-pressed="true"` 면 채움), `.badge`, `.input`(늘 흰 바탕 검정 글자, 52px, 20px), `.rule`(아래 2px 줄), `.text-btn`(44px)
- `Shell({ title, links, children }: { title: React.ReactNode; links?: { href: string; label: string }[]; children: React.ReactNode })` — 휴대폰은 위쪽 검은 제목 띠와 `links`(기본 「홈으로」), PC 는 왼쪽 검은 칸에 제목과 전체 메뉴
- `Badge({ tone, children }: { tone?: "red" | "gold"; children: React.ReactNode })` — 없으면 글자색 테두리
- `Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode })`
- `Key({ children }: { children: React.ReactNode })` — `keys:` 에서만 보이는 단축키 글자(14px, 400)

- [ ] **Step 1:** 브랜치를 만들고 기준선을 잰다. `git switch -c ui-renewal && npm test && npm run typecheck && npm run test:e2e` → 단위 273, E2E 74 통과
- [ ] **Step 2:** `app/ui.test.tsx` 를 쓴다
  ```tsx
  const html = renderToStaticMarkup(<Chip on onClick={() => {}}>전체</Chip>);
  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain('type="button"');
  expect(renderToStaticMarkup(<Shell title="통계">본문</Shell>)).toMatch(/<h1[^>]*>통계<\/h1>/);
  ```
- [ ] **Step 3:** 실패를 확인한다. `npx vitest run app/ui.test.tsx` → `./ui` 를 찾지 못함
- [ ] **Step 4:** `globals.css` 와 `ui.tsx` 를 쓴다. `:root` 에 `color-scheme: light`. 옛 변수는 밝은 값만 남기고 어두운 모드 블록은 지운다
- [ ] **Step 5:** `layout.tsx` 글꼴 링크를 스펙의 세 글꼴로 바꾸고, `themeColor` `"#000000"`, `statusBarStyle: "black"`. 매니페스트의 두 색도 `#000000`
- [ ] **Step 6:** 아이콘 `BG` 를 `0,0,0`, `FG` 를 `255,255,255` 로 바꾸고 `npm run icons`. `sw.js` 의 `VERSION` 을 `"n2v-v2"` 로 올린다(옛 아이콘이 캐시에 남지 않게)
- [ ] **Step 7:** `npx vitest run app/ui.test.tsx && npm run typecheck && npm run build` 통과를 보고 커밋한다

### Task 2: 학습 화면

**Files:** Modify `app/study/CardFace.tsx`, `app/study/CardFace.test.tsx`, `app/study/StudySession.tsx`, `app/study/page.tsx`, `app/RecoveryNotice.tsx`, `app/globals.css` · Create `e2e/design.spec.ts` · 시안 `F-learn` `F-s2r-*` `F-s2m-*` `F-r2m-*` `F-done` `F-pc-q` `F-pc-a`

**Interfaces — Produces:** `CardStage({ card, revealed })`, `CardAnswer({ card, revealed })`. 둘의 props 는 지금 `CardFace` 와 같고 `CardFace` 는 없앤다. `data-testid`: `card-kanji` `card-reading` `card-meaning`(보일 때만 렌더). CSS: `.study`(두 칸), `.fit-kanji` `.fit-reading`(`style={{ "--n": 글자 수 }}`).

- [ ] **Step 1:** `CardFace.test.tsx` 의 렌더를 `<><CardStage …/><CardAnswer …/></>` 로 바꾸고 기존 단언은 그대로 둔다. 더한다
  ```tsx
  it("한자 -> 뜻 카드는 공개 전에 읽기도 DOM 에 넣지 않는다", …) // not.toContain("かんきょう")
  it("질문은 답이 들어갈 자리에 나온다", …) // s2r: CardStage 에 "읽기는?", CardAnswer 에 없음. s2m · r2m: CardAnswer 에 "뜻은?"
  ```
- [ ] **Step 2:** `e2e/design.spec.ts` 를 쓴다. 이미 배운 단어(`stage = 2`, 오늘 복습)로 「問い合わせる / といあわせる / 문의하다」, 「抽象的だ / ちゅうしょうてきだ / 부수다, 망치다, (체면을) 손상시키다」를 넣고, 뷰포트 390×844 · 390×664 · 1280×800 마다 모든 카드에서
  - 정답을 열기 전후로 이미 보이던 `card-kanji` 또는 `card-reading` 의 `x` `y` `width` 차이가 1px 이하
  - `document.documentElement.scrollWidth <= clientWidth`
  - 「알았음」 버튼 아래쪽이 뷰포트 안에 있다
  - 844×390 에서는 「알았음」을 `scrollIntoViewIfNeeded()` 한 뒤 누를 수 있고, `card-kanji` 와 `card-reading` 상자가 겹치지 않는다
- [ ] **Step 3:** 둘 다 실패하는 것을 본다. `npx vitest run app/study` · `npx playwright test e2e/design.spec.ts`
- [ ] **Step 4:** `.study` 를 만든다. 첫째 칸의 크기가 둘째 칸 내용과 무관해야 글자가 움직이지 않는다
  ```css
  .study { min-height: 100dvh; display: grid; grid-template-rows: max(50dvh, 300px) minmax(50dvh, auto); }
  /* pc */ .study { grid-template-rows: minmax(100dvh, auto); grid-template-columns: 56% 44%; }
  /* pc */ .study > :first-child { height: 100dvh; } /* 오른쪽이 길어져도 왼쪽은 그대로 */
  ```
- [ ] **Step 5:** `CardStage` · `CardAnswer` · 머리말 · 버튼을 시안대로 옮긴다. 머리말 배지: 「새 단어」 「다시」 제목 「연습 · 주기 영향 없음」 「취약」(빨강, ★ 대신) 「읽기 주의」(금색). 순번은 `span.tabular-nums`, 버튼은 `footer` 안에 둔다(E2E 가 쓴다). 진행 막대는 지운다
- [ ] **Step 6:** `EditOverlay`(검은 창, 칸마다 이름 표기 · 읽기 · 뜻), `Done`, `RecoveryNotice`, `page.tsx` 의 빈 화면을 옮긴다. `Done` 의 「오늘의 학습 완료」는 한 덩어리 글자로 둔다
- [ ] **Step 7:** `npx vitest run app/study && npx playwright test e2e/design.spec.ts e2e/undo.spec.ts e2e/flows.spec.ts e2e/perf.spec.ts` 통과
- [ ] **Step 8:** 시안과 나란히 본 뒤 커밋한다

### Task 3: 실전 테스트

**Files:** Modify `app/test/QuestionFace.tsx`, `app/test/QuestionFace.test.tsx`, `app/test/TestSession.tsx`, `app/test/page.tsx`, `app/globals.css`, `e2e/typing-test.spec.ts` · 시안 `F-test-*`

**Interfaces — Consumes:** Task 1 의 클래스, Task 2 의 `--n`. `QuestionFace` · `VerdictLine` · `MeaningVerdictLine` · `DiffLine` 의 props 는 그대로다.

- [ ] **Step 1:** 단위 테스트의 기대 문구를 바꾼다: 「읽기를 맞혔습니다」 「읽기를 틀렸습니다」 「뜻을 맞혔습니다」 「뜻을 틀렸습니다」 「부분 정답, 0.5점」. 어긋난 음절은 `["そ", "しょ"]`, 빠진 음절은 `["＿", "っ"]`. 자리 모양(`shape`)과 누출 단언은 그대로 둔다
- [ ] **Step 2:** E2E 의 기대 문구를 바꾼다: `result-summary` 「3문제 중 2개」 → 「2 / 3」, `result-detail` 「읽기 2 / 3 · 뜻 2.5 / 3」 → 「읽기 2 / 3, 뜻 2.5 / 3」, 판정 문구는 Step 1 과 같다. 「키보드가 열린 화면」의 위치 단언은 고치지 않는다
- [ ] **Step 3:** `npx vitest run app/test` 실패를 본다
- [ ] **Step 4:** 화면을 옮긴다. `.test-stage` 의 세 줄 자리와 키보드 때 2:1 배분은 유지하고 왼쪽 정렬, 한자 크기는 스펙의 식. 판정 두 줄과 입력칸은 `.on-white` 면. 입력칸은 외곽선을 끄고 안쪽 테두리로 입력 중 2px 검정, 정답 4px 검정, 부분 정답 4px 금색, 오답 4px 빨강. 「이것도 정답」이 나오면 입력칸 글자는 16px
- [ ] **Step 5:** 시작 · 완료 · 안내 화면을 옮긴다. 완료 화면의 부분 정답 목록도 유지한다
- [ ] **Step 6:** `npx vitest run app/test && npx playwright test e2e/typing-test.spec.ts` 통과 → 시안과 비교 → 커밋

### Task 4: 홈

**Files:** Modify `app/page.tsx`, `app/GroupList.tsx`, `app/BackupWarning.tsx`, `e2e/undo.spec.ts`, `e2e/typing-test.spec.ts` · 시안 `F-home` `F-home-done` `F-pc-home`

- [ ] **Step 1:** E2E 를 바꾼다: `span.text-3xl` → `getByTestId("today-count")` 가 `"2"`, 「오늘의 복습 주기」 → `getByTestId("today-count")` 가 보인다. 「최근 7일」 구역의 「복습 0」 단언은 그대로 둔다
- [ ] **Step 2:** 화면을 옮긴다. 숫자만 `<span data-testid="today-count">` 로 감싼다. 최근 7일은 `<section>` 안에 「최근 7일 신규 86, 복습 241, 정답률 82%」. 연습 퀴즈 안내 한 줄을 남긴다. 「시작」 링크 이름에 `Key` 로 Enter 를 붙이고, 실전 테스트 줄에는 「시작」을 쓰지 않는다. 단어가 없을 때의 화면도 같은 검은 면으로 만든다
- [ ] **Step 3:** `npx playwright test e2e/undo.spec.ts e2e/flows.spec.ts e2e/typing-test.spec.ts` 통과 → 시안과 비교 → 커밋

### Task 5: 단어 목록과 수정 창

**Files:** Modify `app/words/WordList.tsx`, `app/words/page.tsx`, `app/WordEditDialog.tsx`, `e2e/flows.spec.ts` · 시안 `F-words` `F-edit` `F-pc-words`

**Interfaces — Produces:** `WordRow({ word, onEdit }: { word: Word; onEdit: () => void })`. 줄 전체가 버튼 하나이고, 같은 마크업이 휴대폰에서는 두 줄, PC 에서는 일곱 칸 격자가 된다(두 벌을 그리면 `getByText` 가 둘을 찾는다).

- [ ] **Step 1:** `flows.spec.ts` 를 바꾼다: 목록에 「삭제」 버튼이 없다(`toHaveCount(0)`) → 줄을 눌러 창을 열고 창의 「삭제」로 지운다. 거르기 테스트를 더한다: 「신규」를 누르면 `aria-pressed` 가 true, 다시 누르면 「전체」가 true. 「오답노트」와 「신규」를 켠 뒤 「전체」를 누르면 둘 다 false
- [ ] **Step 2:** 실패를 본다. `npx playwright test e2e/flows.spec.ts`
- [ ] **Step 3:** 옮긴다. `WordRow` 의 삭제 처리는 지우고 `WordEditDialog` 의 것만 쓴다. 다음 복습은 `studyDate()` 와 같은 해면 `1/3`, 다른 해면 `2028/1/3`. 수정 창은 `role="dialog"` 와 `aria-labelledby`, 「뜻」 칸의 이름은 정확히 「뜻」
- [ ] **Step 4:** 통과 → 시안과 비교 → 커밋

### Task 6: 단어 추가

**Files:** Modify `app/add/AddForm.tsx`, `app/add/PasteForm.tsx` · 시안 `F-add`

- [ ] **Step 1:** 옮긴다. 읽기 칸의 상태 안내(「표기에서 친 …로 채웠습니다」, 가나 단어 확정)는 `<label>` 밖에 두고 `aria-describedby` 로 잇는다. 안에 두면 이름에 「표기」가 들어가 표기 칸과 구별되지 않는다. 자동 채움이면 읽기 칸 테두리가 금색이다. 「최근 추가」 줄은 Task 5 처럼 줄을 누르면 수정 창이 열리고, 「뜻 갱신」 배지는 남긴다. 붙여넣기 표는 입력칸 글자 16px, 오류 줄은 빨강 글자
- [ ] **Step 2:** `npx playwright test e2e/flows.spec.ts` 통과 → 시안과 비교 → 커밋

### Task 7: 오답 기록

**Files:** Modify `app/mistakes/new/MistakeForm.tsx`, `e2e/mistakes.spec.ts` · 시안 `F-mistake`

- [ ] **Step 1:** E2E 를 바꾼다. 도우미 둘을 두고 `selectOption` · `toHaveValue` 를 모두 옮긴다
  ```ts
  const category = (page: Page, name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
  const pickedCategory = (page: Page) => page.locator('input[name="category"]:checked'); // 없으면 toHaveCount(0)
  ```
  「+ 선택지 추가」 → 「선택지 추가」. 「왜」에서 Enter 뒤에는 첫 라디오에 포커스가 있고 아무것도 골라지지 않았다. 새 테스트: 고르지 않고 Enter → 「분류를 골라주세요.」이고 `mistakeRows()` 가 비어 있다. 이어서 `ArrowDown` → 「접속 실수」가 골라지고 Enter → 저장된다
- [ ] **Step 2:** 실패를 본다. `npx playwright test e2e/mistakes.spec.ts`
- [ ] **Step 3:** 옮긴다. `role="radiogroup"` `aria-label="분류"` 안에 `name="category"` 라디오 7개. `categoryRef` 는 골라진 라디오, 없으면 첫 라디오를 가리킨다. 라디오의 `keydown` Enter 가 `save()` 를 부른다. 설명 목록(`dl`)은 라디오 줄에 합쳐지므로 지운다. 범위 안내와 저장 결과 문구는 그대로 둔다
- [ ] **Step 4:** 통과 → 시안과 비교 → 커밋

### Task 8: 통계, 설정, 로그인, 연결 안내

**Files:** Modify `app/stats/page.tsx`, `app/settings/SettingsForm.tsx`, `app/login/page.tsx`, `app/SetupNotice.tsx`, `e2e/typing-test.spec.ts` · 시안 `F-stats` `F-settings` `F-login`

- [ ] **Step 1:** E2E 의 `/실전 테스트 문제 수/` 를 `/문제 수/` 로 바꾼다. 「상시」로 시작하는 체크박스, `/되돌리기 시간/`, `/복습 상한/` 이름은 유지한다
- [ ] **Step 2:** 옮긴다. 표의 숫자는 `toLocaleString("ko-KR")`. 로그인 칸에 「비밀번호」 이름을 붙인다. 설정의 설명 글은 지금 내용을 모두 남긴다
- [ ] **Step 3:** `npx playwright test e2e/typing-test.spec.ts e2e/undo.spec.ts` 통과 → 시안과 비교 → 커밋

### Task 9: 정리와 전체 검증

**Files:** Modify `app/globals.css`, `e2e/design.spec.ts`, `CLAUDE.md` · Create `app/design.test.ts`

- [ ] **Step 1:** `app/design.test.ts`: `app/**/*.tsx`(테스트 제외)와 `globals.css` 에 아래가 하나도 없다
  ```ts
  const BANNED = /\b(?:text|bg|border|accent)-(?:accent|muted|surface|border|warn|danger)\b|--(?:accent|muted|surface|border|warn|danger)\b|\b(?:shadow-(?:sm|md|lg|xl)|bg-gradient|transition|animate-)/;
  ```
- [ ] **Step 2:** 실패 목록을 보고 남은 곳을 옮긴 뒤 옛 변수와 `.jp-xl` `.jp-lg` `.jp-md` `ruby` `rt` 규칙을 지운다
- [ ] **Step 3:** `design.spec.ts` 에 더한다. 경로 `/` `/study` `/test` `/words` `/add` `/mistakes/new` `/stats` `/settings` `/login` 을 320×568 · 390×844 · 1280×800 에서 열어 가로 넘침이 없고, 390 폭에서 보이는 `input`(체크 · 라디오 · 범위 제외) `select` `textarea` 의 `font-size` 가 16px 이상이다. `page.emulateMedia({ colorScheme: "dark" })` 로 `/words` 를 열면 `body` 배경이 `rgb(255, 255, 255)`, 검색 칸 글자가 `rgb(0, 0, 0)` 이다
- [ ] **Step 4:** `npm test && npm run typecheck && npx eslint . && npm run build && npm run test:e2e` 모두 통과
- [ ] **Step 5:** 스크래치패드의 WebKit 설정(데스크톱 사파리, iPhone 15)으로 `design.spec.ts` 와 `typing-test.spec.ts` 를 돌려 통과를 본다
- [ ] **Step 6:** `CLAUDE.md` 를 고친다: 구조에 `app/ui.tsx`, `CardStage` · `CardAnswer`, 자리 고정 규칙과 색 규칙, 분류 라디오, 초록 · 회색 포커스 문장, 테스트 개수. 커밋한다
- [ ] **Step 7:** 사용자에게 실제 앱 캡처를 보이고, 아이폰 실기기는 미확인이라고 밝히고, main 병합과 push(운영 배포) 승인을 묻는다

### Task 10: 움직임 (2027-01-01 사용자 추가 요청)

**Files:** Create `app/useClosing.ts`, `app/HomeMain.tsx`, `e2e/motion.spec.ts` · Modify `app/globals.css`, `app/design.test.ts`, 각 화면의 클래스 · 규칙은 스펙의 「움직임」

- [ ] **Step 1:** `e2e/motion.spec.ts`: 시작된 전환과 애니메이션을 모두 적어 두고 본다. 카드를 열고 채점하는 동안 하나도 없고 완료 화면에서만 `rise` 가 나온다 / 누르는 동안 `scale(0.97)` · `0.98` / 수정 창은 `transform` 으로 나타나고 단추로 닫으면 `opacity` 가 보이며 Esc 직후에는 없다 / 홈은 처음 열 때만 `rise` / 저장 알림과 새 줄 / `prefers-reduced-motion` 에서는 `fade` 만
- [ ] **Step 2:** 실패를 본 뒤 구현한다. `design.test.ts` 는 화면 파일에 적은 움직임, `transition: all`, `ease-in`, `scale(0)`, 300ms 초과를 막는다
- [ ] **Step 3:** 전체 E2E 와 WebKit 을 다시 통과시키고 커밋한다

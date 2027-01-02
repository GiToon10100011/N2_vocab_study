import { expect, test, type Locator, type Page } from "@playwright/test";
import { MARK, authenticate, daysAgo, resetDb, seed, sql } from "./helpers";

/* 화면 배치 규칙: docs/superpowers/specs/2027-01-01-ui-renewal-design.md */

test.beforeEach(async ({ context, baseURL }) => {
  await authenticate(context, baseURL!);
});

test.afterAll(resetDb);

const noSideScroll = async (page: Page, where: string) => {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over, `${where}: 가로로 넘친 폭`).toBeLessThanOrEqual(0);
};

/** 단어장에서 가장 긴 축에 드는 값들. 표기 6자 · 읽기 9자 · 뜻 22자. */
const LONG = [
  { surface: "問い合わせる", reading: "といあわせる", meaning: "문의하다" },
  {
    surface: "抽象的だ",
    reading: "ちゅうしょうてきだ",
    meaning: "부수다, 망치다, (체면을) 손상시키다",
  },
  { surface: "環境", reading: "かんきょう", meaning: "환경" },
  { surface: "マイペース", reading: "マイペース", meaning: "마이페이스 (자기 방식대로 일을 진행함)" },
];

/** 카드 유형은 무작위로 뽑힌다. 마지막에 틀린 유형으로 고정해 세 유형이 늘 모두 나오게 한다(가나 단어는 늘 뜻 문제). */
const CARDS = [
  ...LONG.map((w) => ({ ...w, kind: w.surface === "抽象的だ" ? "s2r" : "r2m" })),
  { surface: "普及", reading: "ふきゅう", meaning: "보급, 널리 퍼짐", kind: "s2m" },
];

test.describe("학습 카드의 자리 고정", () => {
  test.beforeEach(async () => {
    await resetDb();
    await seed(CARDS, daysAgo(10));
    // 이미 배운 단어라 학습 카드 없이 바로 문제가 나온다.
    await sql().query(
      `update words w set stage = 2, next_review = current_date - 1, correct_count = 2, last_wrong_type = c.kind
         from unnest($2::text[], $3::text[]) as c(surface, kind)
        where w.note = $1 and w.surface = c.surface`,
      [MARK, CARDS.map((c) => c.surface), CARDS.map((c) => c.kind)],
    );
  });

  const shown = async (loc: Locator) => ((await loc.count()) > 0 ? await loc.boundingBox() : null);

  for (const size of [
    { name: "휴대폰", width: 390, height: 844, scroll: false },
    { name: "사파리 주소창이 보이는 휴대폰", width: 390, height: 664, scroll: false },
    { name: "PC", width: 1280, height: 800, scroll: false },
    { name: "가로로 눕힌 휴대폰", width: 844, height: 390, scroll: true },
  ]) {
    test(`${size.name}(${size.width}×${size.height}): 답을 열어도 보이던 글자가 움직이지 않고 버튼이 가려지지 않는다`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto("/study");

      const kinds = new Set<string>();
      for (let i = 0; i < CARDS.length; i++) {
        const kanji = page.getByTestId("card-kanji");
        const reading = page.getByTestId("card-reading");
        await expect(page.getByRole("button", { name: /정답 보기/ })).toBeVisible();
        await noSideScroll(page, `문제 ${i + 1}`);
        const before = { kanji: await shown(kanji), reading: await shown(reading) };
        expect(before.kanji ?? before.reading, "문제에 보이는 글자").not.toBeNull();
        kinds.add(!before.kanji ? "r2m" : (await page.getByText("읽기는?").count()) ? "s2r" : "s2m");

        const reveal = (await page.getByRole("button", { name: /정답 보기/ }).boundingBox())!;
        await page.getByRole("button", { name: /정답 보기/ }).click();
        const known = page.getByRole("button", { name: /알았음/ });
        await expect(known).toBeVisible();
        await noSideScroll(page, `정답 ${i + 1}`);

        const scrolled = await page.evaluate(() => window.scrollY);
        for (const [what, old, loc] of [
          ["한자", before.kanji, kanji],
          ["읽기", before.reading, reading],
        ] as const) {
          if (!old) continue;
          const now = (await loc.boundingBox())!;
          expect(Math.abs(now.x - old.x), `${what} x`).toBeLessThanOrEqual(1);
          if (!size.scroll) expect(Math.abs(now.y + scrolled - old.y), `${what} y`).toBeLessThanOrEqual(1);
          expect(Math.abs(now.width - old.width), `${what} 너비`).toBeLessThanOrEqual(1);
        }

        const k = await shown(kanji);
        const r = await shown(reading);
        if (k && r) expect(k.y + k.height, "한자 아래 끝과 읽기 위 끝").toBeLessThanOrEqual(r.y + 1);
        for (const box of [k, r]) {
          if (box) expect(box.x + box.width, "글자의 오른쪽 끝").toBeLessThanOrEqual(size.width);
        }

        if (size.scroll) await known.scrollIntoViewIfNeeded();
        const box = (await known.boundingBox())!;
        expect(box.y, "알았음 위쪽").toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, "알았음 아래쪽").toBeLessThanOrEqual(size.height);

        // 정답 보기와 채점 버튼은 같은 높이에 있다. 손가락을 옮기지 않고 이어서 누른다.
        if (!size.scroll) expect(Math.abs(box.y - reveal.y), "정답 보기와 알았음의 높이").toBeLessThanOrEqual(1);

        // 알았음은 왼쪽이다. 바뀌면 손이 기억한 대로 눌러 잘못 채점한다.
        const unknown = (await page.getByRole("button", { name: /몰랐음/ }).boundingBox())!;
        expect(box.x, "알았음이 왼쪽").toBeLessThan(unknown.x);

        await known.click();
      }
      expect([...kinds].sort(), "나온 카드 유형").toEqual(["r2m", "s2m", "s2r"]);
      await expect(page.getByText("오늘의 학습 완료")).toBeVisible();
      await noSideScroll(page, "완료");
    });
  }
});

const PATHS = ["/", "/study", "/test", "/words", "/add", "/mistakes/new", "/stats", "/settings", "/login"];

test.describe("모든 화면", () => {
  test.beforeEach(async () => {
    await resetDb();
    // 오늘 복습 · 오답노트 · 실전 테스트 대상이 모두 있어 홈의 줄이 빠짐없이 나온다.
    await seed(LONG, daysAgo(10));
    await sql().query(
      `update words set stage = 2, next_review = current_date - 1, correct_count = 2, wrong_count = 5 where note = $1`,
      [MARK],
    );
    await sql().query(
      `insert into reviews (word_id, prompt_type, correct, reviewed_at)
       select id, 's2r', true, now() - interval '3 days' from words where note = $1`,
      [MARK],
    );
    // 연도가 붙는 날짜가 목록에서 가장 길다. 오늘이 며칠이든 한 줄은 그렇게 만든다.
    await sql().query(`update words set next_review = '2031-12-31' where surface = '問い合わせる'`);
  });

  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1024, 768],
    [1280, 800],
  ]) {
    test(`${width}×${height} 에서 가로로 넘치지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      for (const path of PATHS) {
        await page.goto(path);
        await expect(page.locator("main")).toBeVisible();
        await noSideScroll(page, path);
      }

      // 목록의 표기와 읽기는 한 줄에 다 보인다. 칸이 좁으면 한 글자씩 세로로 꺾인다.
      await page.goto("/words");
      for (const w of LONG) {
        const row = page.getByRole("button", { name: w.surface });
        for (const text of new Set([w.surface, w.reading])) {
          const cell = row.getByText(text, { exact: true });
          const lines = await cell.evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
          });
          expect(lines, `${text} 의 줄 수`).toBe(1);
        }
        // 줄 안의 글자끼리 겹치지 않는다. 연도가 붙은 날짜가 가장 길다.
        const overlaps = await row.evaluate((el) => {
          const boxes: { text: string; r: DOMRect }[] = [];
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const node = walker.currentNode;
            if (!node.textContent?.trim() || node.parentElement?.closest(".sr-only, .wrong-label")) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) if (r.width > 0) boxes.push({ text: node.textContent, r });
          }
          return boxes.flatMap((a, i) =>
            boxes
              .slice(i + 1)
              .filter(
                (b) =>
                  a.r.left < b.r.right - 1 &&
                  b.r.left < a.r.right - 1 &&
                  a.r.top < b.r.bottom - 4 &&
                  b.r.top < a.r.bottom - 4,
              )
              .map((b) => `${a.text} / ${b.text}`),
          );
        });
        expect(overlaps, `${w.surface} 줄에서 겹친 글자`).toEqual([]);
      }

      await page.getByRole("button", { name: "環境" }).click();
      const dialog = (await page.getByRole("dialog").boundingBox())!;
      expect(dialog.x, "수정 창 왼쪽").toBeGreaterThanOrEqual(0);
      expect(dialog.x + dialog.width, "수정 창 오른쪽").toBeLessThanOrEqual(width);
      await page.getByRole("button", { name: "저장" }).scrollIntoViewIfNeeded();
      await expect(page.getByRole("button", { name: "저장" })).toBeInViewport();
    });
  }

  test("휴대폰에서 입력칸 글자는 16px 이상이고 누르는 것은 44px 이상이다", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of PATHS) {
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      // 16px 보다 작으면 아이폰 사파리가 칸을 누를 때 화면을 확대한다.
      const small = await page.evaluate(() => {
        const name = (el: Element) => `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent ?? ""}`.trim();
        const shown = (sel: string) =>
          [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => el.checkVisibility() && el.offsetWidth > 1);
        return [
          ...shown("input:not([type=checkbox],[type=radio],[type=range],[type=file]), select, textarea")
            .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
            .map((el) => `글자 ${getComputedStyle(el).fontSize}: ${name(el)}`),
          ...shown("a, button, select, input:not([type=checkbox],[type=radio],[type=range])")
            .filter((el) => el.getBoundingClientRect().height < 44)
            .map((el) => `높이 ${el.getBoundingClientRect().height}: ${name(el)}`),
        ];
      });
      expect(small, path).toEqual([]);
    }
  });

  test("기기가 어두운 모드여도 같은 색이다", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/words");
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.getByLabel("단어 검색")).toHaveCSS("color", "rgb(0, 0, 0)");
    await expect(page.getByLabel("단어 검색")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  });
});

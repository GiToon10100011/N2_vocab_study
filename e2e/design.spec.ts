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

test.describe("학습 카드의 자리 고정", () => {
  test.beforeEach(async () => {
    await resetDb();
    await seed(LONG, daysAgo(10));
    // 이미 배운 단어라 학습 카드 없이 바로 문제가 나온다.
    await sql().query(
      `update words set stage = 2, next_review = current_date - 1, correct_count = 2 where note = $1`,
      [MARK],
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

      for (let i = 0; i < LONG.length; i++) {
        const kanji = page.getByTestId("card-kanji");
        const reading = page.getByTestId("card-reading");
        await expect(page.getByRole("button", { name: /정답 보기/ })).toBeVisible();
        await noSideScroll(page, `문제 ${i + 1}`);
        const before = { kanji: await shown(kanji), reading: await shown(reading) };
        expect(before.kanji ?? before.reading, "문제에 보이는 글자").not.toBeNull();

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
      await expect(page.getByText("오늘의 학습 완료")).toBeVisible();
      await noSideScroll(page, "완료");
    });
  }
});

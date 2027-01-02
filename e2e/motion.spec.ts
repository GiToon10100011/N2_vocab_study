import { expect, test, type Page } from "@playwright/test";
import { MARK, authenticate, daysAgo, resetDb, seed, sql } from "./helpers";

/* 움직임 규칙: docs/superpowers/specs/2027-01-01-ui-renewal-design.md 의 「움직임」.
   자주 보는 것과 키보드로 하는 일은 움직이지 않고, 누르는 반응 · 가끔 여는 창 · 드문 순간만 움직인다. */

const WORDS = [
  { surface: "環境", reading: "かんきょう", meaning: "환경" },
  { surface: "普及", reading: "ふきゅう", meaning: "보급, 널리 퍼짐" },
];

type Move = { kind: string; name: string; on: string };

/** 시작된 전환과 애니메이션을 모두 적는다. 짧게 지나가는 것도 놓치지 않는다. */
async function recordMoves(page: Page) {
  await page.addInitScript(() => {
    const moves: Move[] = [];
    (window as unknown as { moves: Move[] }).moves = moves;
    const on = (e: Event) => (e.target as Element).getAttribute?.("class") ?? "";
    document.addEventListener("transitionrun", (e) =>
      moves.push({ kind: "transition", name: e.propertyName, on: on(e) }),
    );
    document.addEventListener("animationstart", (e) =>
      moves.push({ kind: "animation", name: e.animationName, on: on(e) }),
    );
  });
}
const moves = (page: Page) => page.evaluate(() => (window as unknown as { moves: Move[] }).moves);
const clearMoves = (page: Page) =>
  page.evaluate(() => void ((window as unknown as { moves: Move[] }).moves.length = 0));

test.beforeEach(async ({ context, baseURL, page }) => {
  await authenticate(context, baseURL!);
  await resetDb();
  await seed(WORDS, daysAgo(10));
  await sql().query(
    `update words set stage = 2, next_review = current_date - 1, correct_count = 2 where note = $1`,
    [MARK],
  );
  await recordMoves(page);
});

test.afterAll(resetDb);

test("카드를 열고 채점하는 동안은 움직이지 않고, 완료 화면만 떠오른다", async ({ page }) => {
  await page.goto("/study");
  for (let i = 0; i < WORDS.length; i++) {
    await expect(page.getByRole("button", { name: /정답 보기/ })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: /알았음/ })).toBeVisible();
    expect(await moves(page), `카드 ${i + 1}`).toEqual([]);
    await page.keyboard.press("1");
  }
  await expect(page.getByText("오늘의 학습 완료")).toBeVisible();
  await expect.poll(async () => (await moves(page)).map((m) => m.name)).toContain("rise");
});

test("누르는 것은 누르는 동안 살짝 줄어든다", async ({ page }) => {
  await page.goto("/words");
  for (const [target, scale] of [
    [page.getByRole("button", { name: "오답노트" }), 0.97],
    [page.getByRole("button", { name: "環境" }), 0.98],
  ] as const) {
    await target.hover();
    await page.mouse.down();
    await expect(target).toHaveCSS("transform", `matrix(${scale}, 0, 0, ${scale}, 0, 0)`);
    // 단추 밖에서 떼면 눌리지 않는다.
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await expect(target).toHaveCSS("transform", "none");
  }
});

test("켜고 끄는 알약은 마우스를 올려도 켜진 것처럼 보이지 않는다", async ({ page }) => {
  await page.goto("/words");
  const chip = page.getByRole("button", { name: "오답노트" });
  await chip.click();
  await expect(chip).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await chip.click(); // 마우스는 그대로 올라가 있다
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await expect(chip).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("수정 창은 커지며 나타나고, 단추로 닫으면 사라지는 모습이 보이며, Esc 는 바로 닫는다", async ({ page }) => {
  await page.goto("/words");
  const dialog = page.getByRole("dialog");

  await page.getByRole("button", { name: "環境" }).click();
  await expect(dialog).toBeVisible();
  await expect
    .poll(async () => (await moves(page)).filter((m) => m.on.includes("dialog ")).map((m) => m.name))
    .toContain("transform");
  await expect(dialog).toHaveCSS("transform", "none");

  await clearMoves(page);
  await page.getByRole("button", { name: /닫기/ }).click();
  await expect(dialog).toHaveCount(0);
  expect((await moves(page)).filter((m) => m.on === "dialog-back").map((m) => m.name)).toContain("opacity");

  await page.getByRole("button", { name: "環境" }).click();
  await expect(dialog).toHaveCSS("transform", "none");
  await clearMoves(page);
  await page.keyboard.press("Escape");
  expect(await dialog.count(), "Esc 를 누른 직후").toBe(0);
});

test("홈은 앱을 열 때만 떠오르고, 안에서 돌아왔을 때는 바로 보인다", async ({ page }) => {
  await page.goto("/");
  await expect.poll(async () => (await moves(page)).map((m) => m.name)).toContain("rise");

  await page.getByRole("link", { name: "통계" }).click();
  await expect(page.getByRole("heading", { name: "통계" })).toBeVisible();
  await clearMoves(page);
  await page.getByRole("link", { name: "홈으로" }).click();
  await expect(page.getByTestId("today-count")).toBeVisible();
  expect((await moves(page)).filter((m) => m.kind === "animation")).toEqual([]);
});

test("저장을 알리는 글과 새로 들어온 줄은 스며든다", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("저장했습니다.")).toBeVisible();
  await expect.poll(async () => (await moves(page)).filter((m) => m.on.includes("appear")).length).toBeGreaterThan(0);

  await page.goto("/add");
  // 처음부터 있던 줄은 움직이지 않는다.
  await expect(page.getByRole("button", { name: "環境" })).toBeVisible();
  expect((await moves(page)).filter((m) => m.on.includes("row-in"))).toEqual([]);
  await page.getByLabel("표기").fill("傾向");
  await page.getByLabel(/읽기/).fill("けいこう");
  await page.getByLabel(/뜻/).fill("경향");
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByRole("button", { name: "傾向" })).toBeVisible();
  await expect.poll(async () => (await moves(page)).filter((m) => m.on.includes("row-in")).length).toBeGreaterThan(0);
});

test("움직임을 줄인 기기에서는 자리를 옮기지 않고 흐림만 바뀐다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect.poll(async () => (await moves(page)).map((m) => m.name)).toContain("fade");
  expect((await moves(page)).map((m) => m.name)).not.toContain("rise");

  await page.goto("/words");
  const chip = page.getByRole("button", { name: "오답노트" });
  await chip.hover();
  await page.mouse.down();
  await expect(chip).toHaveCSS("opacity", "0.7");
  await expect(chip).toHaveCSS("transform", "none");
  await page.mouse.up();

  await clearMoves(page);
  await page.getByRole("button", { name: "環境" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect((await moves(page)).map((m) => m.name)).not.toContain("transform");
});

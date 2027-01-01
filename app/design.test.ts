import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/* 디자인 규칙: docs/superpowers/specs/2027-01-01-ui-renewal-design.md
   옛 색 이름, 그림자, 그라데이션이 다시 들어오지 못하게 하고, 움직임은 globals.css 한 곳에만 둔다. */
const BANNED =
  /\b(?:text|bg|border|accent)-(?:accent|muted|surface|border|warn|danger)\b|--(?:accent|muted|surface|border|warn|danger)\b|\b(?:shadow-(?:sm|md|lg|xl)|bg-gradient)/;
/** 화면 파일에 쓴 Tailwind 움직임 클래스와 인라인 움직임 */
const INLINE_MOTION = /\btransition(?:-(?:all|colors|opacity|transform))?[\s"`]|\b(?:animate|duration|ease|delay)-[\w[]|\b(?:transition|animation):/;

const APP = join(process.cwd(), "app");
const files = readdirSync(APP, { recursive: true, encoding: "utf8" }).filter(
  (f) => (f.endsWith(".tsx") && !f.endsWith(".test.tsx")) || f === "globals.css",
);

describe("디자인 규칙", () => {
  it("화면 파일을 실제로 찾았다", () => {
    expect(files).toContain("globals.css");
    expect(files.length).toBeGreaterThan(15);
  });

  const matches = (file: string, pattern: RegExp) =>
    readFileSync(join(APP, file), "utf8")
      .split("\n")
      .flatMap((line, i) => (pattern.test(line) ? [`${i + 1}: ${line.trim()}`] : []));

  it.each(files)("%s 에 금지한 색 이름 · 그림자가 없다", (file) => {
    expect(matches(file, BANNED)).toEqual([]);
  });

  it.each(files.filter((f) => f !== "globals.css"))("%s 은 움직임을 직접 적지 않는다", (file) => {
    expect(matches(file, INLINE_MOTION)).toEqual([]);
  });

  it("움직임은 이름을 적은 속성만, 300ms 안에서, 자리를 다시 잡지 않는 것만 쓴다", () => {
    expect(matches("globals.css", /transition:\s*(?:all|\d)|ease-in\b(?!-)|scale\(0\)/)).toEqual([]);
    const css = readFileSync(join(APP, "globals.css"), "utf8");
    const times = [...css.matchAll(/(\d+)ms/g)].map((m) => Number(m[1]));
    expect(Math.max(...times)).toBeLessThanOrEqual(300);
    const props = [...css.matchAll(/transition:([^;]+);/g)].flatMap((m) =>
      m[1].split(/,(?![^(]*\))/).map((part) => part.trim().split(/\s+/)[0]),
    );
    expect(new Set(props)).toEqual(new Set(["transform", "opacity", "background-color", "color"]));
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
});

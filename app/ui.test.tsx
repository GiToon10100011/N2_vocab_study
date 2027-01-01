import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Badge, Chip, Key, Shell, shortDay } from "./ui";

describe("공통 조각", () => {
  it("Chip 은 눌린 상태를 aria-pressed 로 알린다", () => {
    const on = renderToStaticMarkup(
      <Chip on onClick={() => {}}>
        전체
      </Chip>,
    );
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain('type="button"');

    const off = renderToStaticMarkup(
      <Chip on={false} onClick={() => {}}>
        전체
      </Chip>,
    );
    expect(off).toContain('aria-pressed="false"');
  });

  it("Badge 의 강조색은 테두리 종류로만 갈린다", () => {
    expect(renderToStaticMarkup(<Badge tone="red">취약</Badge>)).toContain("badge-red");
    expect(renderToStaticMarkup(<Badge tone="gold">읽기 주의</Badge>)).toContain("badge-gold");
    expect(renderToStaticMarkup(<Badge>보류</Badge>)).not.toMatch(/badge-(red|gold)/);
  });

  it("Key 는 마우스가 있는 기기에서만 보이는 클래스를 단다", () => {
    expect(renderToStaticMarkup(<Key>Space</Key>)).toMatch(/class="[^"]*\bkey\b[^"]*"[^>]*>Space</);
  });

  it("Shell 은 제목을 h1 하나로 쓰고, 지금 화면은 메뉴에서 뺀다", () => {
    const html = renderToStaticMarkup(
      <Shell title="통계" current="/stats">
        본문
      </Shell>,
    );
    expect(html).toMatch(/<h1[^>]*>통계<\/h1>/);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("본문");
    expect(html).toContain('href="/words"');
    expect(html).not.toContain('href="/stats"');
  });
});

describe("shortDay", () => {
  it("올해 날짜는 월/일만, 다른 해는 연도까지 적는다", () => {
    expect(shortDay("2027-01-03", "2027-12-31")).toBe("1/3");
    expect(shortDay("2028-01-03", "2027-12-31")).toBe("2028/1/3");
    expect(shortDay("2026-12-31", "2027-01-01")).toBe("2026/12/31");
  });
});

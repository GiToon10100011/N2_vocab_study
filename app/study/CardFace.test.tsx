import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardAnswer, CardStage, type SessionCard } from "./CardFace";
import type { CardKind } from "@/lib/types";

/** 화면에 같이 나오는 두 칸: 한자 · 읽기 칸과 뜻 칸. */
const face = (c: SessionCard, revealed: boolean) =>
  renderToStaticMarkup(
    <>
      <CardStage card={c} revealed={revealed} />
      <CardAnswer card={c} revealed={revealed} />
    </>,
  );

function card(kind: CardKind): SessionCard {
  return {
    key: "k",
    kind,
    weak: false,
    word: {
      id: "w1",
      surface: "環境",
      reading: "かんきょう",
      meaning_ko: "환경",
      stage: 3,
      wrong_count: 0,
    },
  };
}

describe("카드 누출 방지", () => {
  it("한자 -> 읽기 카드는 공개 전에 읽기도 뜻도 DOM 에 넣지 않는다", () => {
    const html = face(card("s2r"), false);
    expect(html).toContain("環境");
    expect(html).not.toContain("환경");
    expect(html).not.toContain("かんきょう");
  });

  it("한자 -> 뜻 카드는 공개 전에 읽기도 뜻도 DOM 에 넣지 않는다", () => {
    const html = face(card("s2m"), false);
    expect(html).toContain("環境");
    expect(html).not.toContain("환경");
    expect(html).not.toContain("かんきょう");
  });

  it("읽기 -> 뜻 카드는 공개 전에 한자도 뜻도 DOM 에 넣지 않는다", () => {
    const html = face(card("r2m"), false);
    expect(html).toContain("かんきょう");
    expect(html).not.toContain("환경");
    expect(html).not.toContain("環境");
  });

  it("공개 후에는 세 유형 모두 읽기와 뜻이 함께 보인다", () => {
    for (const kind of ["s2r", "s2m", "r2m"] as CardKind[]) {
      const html = face(card(kind), true);
      expect(html).toContain("환경");
      expect(html).toContain("かんきょう");
      expect(html).toContain("環境");
    }
  });

  it("학습 카드는 처음부터 세 면을 모두 보여준다", () => {
    const html = face(card("learn"), false);
    expect(html).toContain("環境");
    expect(html).toContain("かんきょう");
    expect(html).toContain("환경");
  });
});

describe("가나 전용 단어", () => {
  function kanaCard(kind: CardKind): SessionCard {
    return {
      key: "k",
      kind,
      weak: false,
      word: {
        id: "w2",
        surface: "きっかけ",
        reading: "きっかけ",
        meaning_ko: "계기",
        stage: 0,
        wrong_count: 0,
      },
    };
  }

  it("학습 카드에서 같은 글자를 두 번 보여주지 않는다", () => {
    const html = face(kanaCard("learn"), false);
    expect(html.split("きっかけ")).toHaveLength(2); // 1회만 등장
    expect(html).toContain("계기");
  });

  it("표기 -> 뜻 카드도 공개 후 표기를 한 번만 보여준다", () => {
    const html = face(kanaCard("s2m"), true);
    expect(html.split("きっかけ")).toHaveLength(2);
    expect(html).toContain("계기");
  });

  it("공개 전에는 뜻이 DOM 에 없다", () => {
    const html = face(kanaCard("s2m"), false);
    expect(html).not.toContain("계기");
  });
});

describe("자리 고정", () => {
  const stage = (kind: CardKind, revealed: boolean) =>
    renderToStaticMarkup(<CardStage card={card(kind)} revealed={revealed} />);
  const answer = (kind: CardKind, revealed: boolean) =>
    renderToStaticMarkup(<CardAnswer card={card(kind)} revealed={revealed} />);

  it("질문은 답이 들어갈 자리에 나온다", () => {
    expect(stage("s2r", false)).toContain("읽기는?");
    expect(answer("s2r", false)).not.toContain("읽기는?");
    for (const kind of ["s2m", "r2m"] as CardKind[]) {
      expect(answer(kind, false)).toContain("뜻은?");
      expect(stage(kind, false)).not.toContain("뜻은?");
    }
  });

  it("답을 열면 질문이 사라지고 그 자리에 답이 나온다", () => {
    expect(stage("s2r", true)).not.toContain("읽기는?");
    expect(stage("s2r", true)).toContain("かんきょう");
    expect(answer("s2m", true)).not.toContain("뜻은?");
    expect(answer("s2m", true)).toContain("환경");
  });

  it("읽기 -> 뜻 카드의 가나 전용 단어는 읽기 자리에 한 번만 나온다", () => {
    const kana = card("r2m");
    kana.word = { ...kana.word, surface: "きっかけ", reading: "きっかけ", meaning_ko: "계기" };
    const html = face(kana, true);
    expect(html.split("きっかけ")).toHaveLength(2);
    expect(html).toContain('data-testid="card-reading"');
  });
});

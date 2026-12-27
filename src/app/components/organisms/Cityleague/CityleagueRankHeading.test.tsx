// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import CityleagueRankHeading from "@app/components/organisms/Cityleague/CityleagueRankHeading";

afterEach(cleanup);

const section = { key: "1", label: "🥇 優勝", accent: "bg-amber-400", results: [{}] };

describe("CityleagueRankHeading", () => {
  it("デッキの呼び名を渡すと、見出しの中に順位の名前と並べて出す(人数は見出しの外)", () => {
    const { container } = render(
      <CityleagueRankHeading section={section} deckName="ドラパルトex(バシャーモ型)" />,
    );

    const heading = container.querySelector("h2")!;
    // 順位とデッキ名のあいだに空白が入る(繋げて読まれない)
    expect(heading.textContent).toBe("🥇 優勝 ドラパルトex(バシャーモ型)");
    expect(container.textContent).toContain("1名");
    expect(heading.textContent).not.toContain("1名");
  });

  it("呼び名が無ければ、順位の名前だけの見出しになる", () => {
    const { container } = render(<CityleagueRankHeading section={section} />);

    expect(container.querySelector("h2")!.textContent).toBe("🥇 優勝");
  });

  it("骨格では見出し要素にせず、まだ分からない呼び名は読めない棒にする", () => {
    const { container } = render(
      <CityleagueRankHeading section={section} deckName="〇〇〇〇〇" skeleton deckNameUnknown />,
    );

    expect(container.querySelector("h1, h2")).toBeNull();
    // 代わりの文字は見えない形で敷くだけ
    expect(container.querySelector(".invisible")?.textContent).toBe("〇〇〇〇〇");
  });

  it("骨格でも、呼び名が分かっていればそのまま出す", () => {
    const { container } = render(
      <CityleagueRankHeading section={section} deckName="ドラパルトex" skeleton />,
    );

    expect(container.querySelector(".invisible")).toBeNull();
    expect(container.textContent).toContain("ドラパルトex");
  });
});

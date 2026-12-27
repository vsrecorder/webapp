import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";

import CityleagueDeckCardTexts from "@app/components/organisms/Cityleague/CityleagueDeckCardTexts";

import { ResultCardEntry } from "@app/types/cityleague_result";
import { DeckSummaryType } from "@app/types/deckcard";

const entry = (rank: number, name: string, code: string): ResultCardEntry => ({
  player_id: `p-${name}`,
  player_name: name,
  rank,
  deck_code: code,
});

const summary = (code: string): DeckSummaryType => ({
  code,
  total: 60,
  mainPokemon: ["ドラパルトex"],
  aceSpec: null,
  groups: [
    {
      label: "ポケモン",
      count: 7,
      cards: [
        { name: "ドラパルトex", count: 3 },
        { name: "ドロンチ", count: 4 },
      ],
    },
    { label: "サポート", count: 4, cards: [{ name: "ボスの指令", count: 4 }] },
  ],
});

// React は文字のつなぎ目にコメントを挟むので、文として比べる前に外す
const html = (node: React.ReactElement) => renderToString(node).replace(/<!-- -->/g, "");

describe("CityleagueDeckCardTexts", () => {
  it("デッキごとに、順位・選手名・呼び名と、種類ごとのカード名と枚数を文字で出す", () => {
    const out = html(
      <CityleagueDeckCardTexts
        results={[entry(1, "ソラ", "aaa"), entry(2, "リク", "bbb")]}
        deckSummaries={{ aaa: summary("aaa"), bbb: summary("bbb") }}
        deckNameOf={(code) => (code === "aaa" ? "ドラパルトex(カースドボム型)" : "")}
      />,
    );

    expect(out).toContain("入賞デッキのカードリスト");
    expect(out).toContain("2デッキ");
    expect(out).toContain("優勝 ソラ選手（ドラパルトex(カースドボム型)）");
    // 呼び名が分からないデッキは、順位と選手名だけ
    expect(out).toContain("準優勝 リク選手</h3>");
    expect(out).toContain("ポケモン 7枚</span>：ドラパルトex 3、ドロンチ 4");
    expect(out).toContain("サポート 4枚</span>：ボスの指令 4");
  });

  it("畳んだ状態で出す(details に open を付けない)", () => {
    const out = html(
      <CityleagueDeckCardTexts
        results={[entry(1, "ソラ", "aaa")]}
        deckSummaries={{ aaa: summary("aaa") }}
        deckNameOf={() => ""}
      />,
    );

    expect(out).toMatch(/<details class="[^"]*">/);
  });

  it("デッキコードの無い入賞・内訳を取れなかったデッキは飛ばし、1 つも無ければ節ごと出さない", () => {
    const out = html(
      <CityleagueDeckCardTexts
        results={[entry(1, "ソラ", ""), entry(2, "リク", "bbb"), entry(3, "カイ", "ccc")]}
        deckSummaries={{ ccc: summary("ccc") }}
        deckNameOf={() => ""}
      />,
    );

    expect(out).toContain("1デッキ");
    expect(out).not.toContain("ソラ選手");
    expect(out).not.toContain("リク選手");

    expect(
      html(
        <CityleagueDeckCardTexts
          results={[entry(1, "ソラ", "aaa")]}
          deckSummaries={{}}
          deckNameOf={() => ""}
        />,
      ),
    ).toBe("");
  });
});

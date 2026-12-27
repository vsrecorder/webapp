import { describe, expect, it } from "vitest";

import { DeckArchetypeType } from "@app/types/deck_archetype";
import { CityleagueResultType } from "@app/types/cityleague_result";
import {
  dateWinnersLine,
  dateWinnersOfResults,
  dateWinnersSentence,
  summarizeDateWinners,
} from "@app/utils/cityleagueDateShare";

const archetype = (
  name: string | null,
  variant: string | null,
  sprites: string[],
): DeckArchetypeType => ({
  deckCode: "x",
  archetypeName: name,
  variantName: variant,
  label: name ? [name, variant].filter(Boolean).join(" ") : null,
  sprites,
});

describe("summarizeDateWinners", () => {
  it("主デッキ(型は束ねる)ごとに数え、多い順・同数は名前順に並べる", () => {
    const result = summarizeDateWinners(
      [
        archetype("ドラパルトex", "バシャーモ型", ["0887", "0257"]),
        archetype("ドラパルトex", "ノココッチ型", ["0887", "0982"]),
        archetype("イワパレス", null, ["0558"]),
        archetype("ばけがくれ", null, ["0781", "0354"]),
        archetype("ドラパルトex", "カーストボム型", ["0887"]),
        archetype("イワパレス", null, ["0558"]),
      ],
      3,
    );

    expect(result).toEqual([
      { name: "ドラパルトex", spriteId: "0887", wins: 3 },
      { name: "イワパレス", spriteId: "0558", wins: 2 },
      { name: "ばけがくれ", spriteId: "0781", wins: 1 },
    ]);
  });

  it("分類の無いデッキと未分類は数えない", () => {
    expect(
      summarizeDateWinners([undefined, archetype(null, null, []), archetype("イワパレス", null, ["0558"])], 4),
    ).toEqual([{ name: "イワパレス", spriteId: "0558", wins: 1 }]);
  });

  it("上限の件数で切る", () => {
    const many = ["A", "B", "C", "D", "E"].map((n) => archetype(n, null, []));
    expect(summarizeDateWinners(many, 4)).toHaveLength(4);
  });
});

const result = (id: number, codes: (string | null)[]): CityleagueResultType => ({
  cityleague_schedule_id: "2027s2",
  official_event_id: id,
  league_type: 1,
  date: new Date("2026-12-26"),
  event_detail_result_url: "",
  results: codes.map((code, index) => ({
    player_id: `p${id}-${index}`,
    player_name: "選手",
    rank: index + 1,
    point: 0,
    deck_code: code ?? "",
  })),
});

describe("dateWinnersOfResults", () => {
  const decks = {
    a: { ...archetype("ドラパルトex", "バシャーモ型", ["0887", "0257"]), deckCode: "a" },
    b: { ...archetype("ドラパルトex", null, ["0887"]), deckCode: "b" },
    c: { ...archetype("メガルカリオZex", null, ["0448"]), deckCode: "c" },
    u: { ...archetype(null, null, []), deckCode: "u" },
  };

  it("各大会の優勝(1位)だけを、主デッキごとに全件数える", () => {
    const winners = dateWinnersOfResults(
      [result(1, ["a", "c"]), result(2, ["b", "c"]), result(3, ["c", "a"])],
      decks,
    );

    expect(winners).toEqual([
      { name: "ドラパルトex", spriteId: "0887", wins: 2 },
      { name: "メガルカリオZex", spriteId: "0448", wins: 1 },
    ]);
  });

  it("デッキコード未掲載・分類の無い・未分類の優勝は数えない", () => {
    expect(
      dateWinnersOfResults([result(1, [null]), result(2, ["zzz"]), result(3, ["u"]), result(4, [])], decks),
    ).toEqual([]);
  });
});

describe("dateWinnersLine / dateWinnersSentence", () => {
  const winners = [
    { name: "ドラパルトex", wins: 4 },
    { name: "メガルカリオZex", wins: 3 },
    { name: "タケルライコex", wins: 2 },
    { name: "イワパレス", wins: 1 },
  ];

  it("1 行の内訳は全件を「、」でつなぐ", () => {
    expect(dateWinnersLine(winners)).toBe(
      "ドラパルトex 4件、メガルカリオZex 3件、タケルライコex 2件、イワパレス 1件",
    );
  });

  it("説明文は上位 3 件で、並べきれないときだけ「など」を付ける", () => {
    expect(dateWinnersSentence(winners)).toBe(
      "優勝デッキはドラパルトex（4件）、メガルカリオZex（3件）、タケルライコex（2件）など。",
    );
    expect(dateWinnersSentence(winners.slice(0, 2))).toBe(
      "優勝デッキはドラパルトex（4件）、メガルカリオZex（3件）。",
    );
  });

  it("優勝デッキが分からない日は空文字", () => {
    expect(dateWinnersSentence([])).toBe("");
    expect(dateWinnersLine([])).toBe("");
  });
});

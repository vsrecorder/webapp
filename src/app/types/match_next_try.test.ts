import { describe, expect, it } from "vitest";

import { parseMatchNextTries } from "@app/types/match_next_try";

const item = {
  match_id: "m1",
  record_id: "r1",
  deck_id: "d1",
  event_date: "2026-12-20",
  opponents_deck_info: "ドラパルトex",
  victory_flg: true,
  draw_flg: false,
  pokemon_sprites: [
    { id: "0282", position: 1 },
    { id: "0475", position: 2 },
  ],
  text: "ベンチを1枠あけておく",
};

describe("parseMatchNextTries", () => {
  it("思っていた形なら、そのまま取り出す", () => {
    expect(parseMatchNextTries({ next_tries: [item] })).toEqual([item]);
  });

  it("空の一覧は空で返す", () => {
    expect(parseMatchNextTries({ next_tries: [] })).toEqual([]);
  });

  it("欠けてよい項目が無くても既定値で埋める", () => {
    const rest = { match_id: "m1", record_id: "r1", event_date: "2026-12-20", text: "x" };
    expect(parseMatchNextTries({ next_tries: [rest] })).toEqual([
      {
        ...rest,
        deck_id: "",
        opponents_deck_info: "",
        victory_flg: false,
        draw_flg: false,
        pokemon_sprites: [],
      },
    ]);
  });

  it("スプライトの形が違うものだけ捨てて、行は残す", () => {
    const got = parseMatchNextTries({
      next_tries: [{ ...item, pokemon_sprites: [{ id: "0282" }, null, { id: 1 }, { id: "" }, "x"] }],
    });
    expect(got?.[0].pokemon_sprites).toEqual([{ id: "0282" }]);
  });

  it("形が違えば null（表示しない）", () => {
    expect(parseMatchNextTries(null)).toBeNull();
    expect(parseMatchNextTries({})).toBeNull();
    expect(parseMatchNextTries({ next_tries: "x" })).toBeNull();
    expect(parseMatchNextTries({ next_tries: [{ ...item, text: 1 }] })).toBeNull();
    expect(parseMatchNextTries({ next_tries: [null] })).toBeNull();
  });
});

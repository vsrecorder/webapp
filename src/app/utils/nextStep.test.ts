import { describe, expect, it } from "vitest";

import { LabArchetypeType } from "@app/types/next_step";
import {
  addNextStepDismissed,
  envRankLabel,
  extractNextTry,
  findLabArchetype,
  nextStepDismissedCookieValue,
  parseNextStepDismissed,
  summarizeNextStep,
  usageRateLabel,
} from "@app/utils/nextStep";

type MatchInput = Parameters<typeof summarizeNextStep>[0][number];

let seq = 0;

function match(overrides: Partial<MatchInput> = {}): MatchInput {
  seq++;
  return {
    id: `m${seq}`,
    victory_flg: false,
    draw_flg: false,
    default_victory_flg: false,
    default_defeat_flg: false,
    opponents_deck_info: "",
    memo: "",
    pokemon_sprites: [],
    ...overrides,
  };
}

const win = (overrides: Partial<MatchInput> = {}) => match({ victory_flg: true, ...overrides });
const lose = (name: string, spriteIds: string[] = [], overrides: Partial<MatchInput> = {}) =>
  match({
    opponents_deck_info: name,
    pokemon_sprites: spriteIds.map((id, index) => ({ id, position: index + 1 })),
    ...overrides,
  });

describe("summarizeNextStep", () => {
  it("決着が2戦以上で、勝ちが負け以下の記録に出す", () => {
    expect(summarizeNextStep([win(), lose("A"), lose("B")]).eligible).toBe(true);
    // 五分でも出す
    expect(summarizeNextStep([win(), lose("A")]).eligible).toBe(true);
    // 勝ち越しには出さない
    expect(summarizeNextStep([win(), win(), lose("A")]).eligible).toBe(false);
    // 1戦だけの記録には出さない
    expect(summarizeNextStep([lose("A")]).eligible).toBe(false);
    expect(summarizeNextStep([]).eligible).toBe(false);
  });

  it("引き分けは決着に数えない", () => {
    const summary = summarizeNextStep([lose("A"), match({ draw_flg: true })]);

    expect(summary.wins).toBe(0);
    expect(summary.losses).toBe(1);
    expect(summary.eligible).toBe(false);
  });

  it("不戦敗は負けに数えるが、相手にも書き先にも挙げない", () => {
    const real = lose("ドラパルトex", ["0887"]);
    const summary = summarizeNextStep([real, match({ default_defeat_flg: true })]);

    expect(summary.losses).toBe(2);
    expect(summary.eligible).toBe(true);
    expect(summary.opponents.map((o) => o.name)).toEqual(["ドラパルトex"]);
    expect(summary.lastLostMatchId).toBe(real.id);
  });

  it("負けが不戦敗だけなら出さない(振り返る相手がいない)", () => {
    const summary = summarizeNextStep([
      match({ default_defeat_flg: true }),
      match({ default_defeat_flg: true }),
    ]);

    expect(summary.eligible).toBe(false);
    expect(summary.lastLostMatchId).toBeNull();
  });

  it("同じスプライトの相手はまとめ、負けた数の多い順・同じなら新しい順に3つまで並べる", () => {
    const summary = summarizeNextStep([
      lose("サーナイト", ["0282"]),
      lose("リザードンex", ["0006"]),
      lose("ドラパルトex", ["0887"]),
      lose("タケルライコex", ["1021"]),
      // 並びが逆でも、名前が違っても、同じスプライトなら同じ相手
      lose("サーナイトex", ["0282"]),
    ]);

    expect(summary.opponents.map((o) => [o.name, o.losses])).toEqual([
      ["サーナイトex", 2],
      ["タケルライコex", 1],
      ["ドラパルトex", 1],
    ]);
  });

  it("スプライトの無い相手は名前でまとめ、どちらも無い相手は挙げない", () => {
    const summary = summarizeNextStep([lose("ミライドンex"), lose("ミライドンex"), lose("")]);

    expect(summary.opponents).toHaveLength(1);
    expect(summary.opponents[0]).toMatchObject({ name: "ミライドンex", losses: 2, sprites: [] });
  });

  it("書き先は、相手のいる負けのうちいちばん後ろの対戦", () => {
    const first = lose("A");
    const last = lose("B");
    const summary = summarizeNextStep([first, last, win()]);

    expect(summary.lastLostMatchId).toBe(last.id);
  });

  it("メモにもう書いてある「次に試すこと」を拾う(後ろの対戦を優先)", () => {
    const summary = summarizeNextStep([
      lose("A", [], { memo: "事故\n次に試すこと：先にボスを使う" }),
      win({ memo: "次に試すこと：ベンチを絞る" }),
      lose("B", [], { memo: "次に試すこと：" }),
    ]);

    expect(summary.nextTry).toBe("ベンチを絞る");
  });

  it("書いていなければ null", () => {
    expect(summarizeNextStep([lose("A", [], { memo: "事故" }), lose("B")]).nextTry).toBeNull();
  });
});

describe("extractNextTry", () => {
  it("全角・半角のコロン、行頭の空白を許し、中身のある最初の行を返す", () => {
    expect(extractNextTry("次に試すこと：ボスを温存")).toBe("ボスを温存");
    expect(extractNextTry("  次に試すこと: ボスを温存  ")).toBe("ボスを温存");
    expect(extractNextTry("次に試すこと：\n次に試すこと：2行目")).toBe("2行目");
    expect(extractNextTry("事故\r\n次に試すこと：改行コード\r\n")).toBe("改行コード");
  });

  it("行が無い・中身が空・文の途中にあるだけなら空", () => {
    expect(extractNextTry("")).toBe("");
    expect(extractNextTry(null)).toBe("");
    expect(extractNextTry("次に試すこと：")).toBe("");
    expect(extractNextTry("メモ 次に試すこと：途中")).toBe("");
  });
});

describe("envRankLabel / usageRateLabel", () => {
  it("上位10位までだけ添える", () => {
    expect(envRankLabel(1)).toBe("環境でいちばん多い");
    expect(envRankLabel(2)).toBe("環境で2番目に多い");
    expect(envRankLabel(10)).toBe("環境で10番目に多い");
    expect(envRankLabel(11)).toBeNull();
    expect(envRankLabel(null)).toBeNull();
    expect(envRankLabel(0)).toBeNull();
  });

  it("使用率は小数1桁の%", () => {
    expect(usageRateLabel(0.1234)).toBe("12.3%");
    expect(usageRateLabel(0.05)).toBe("5.0%");
  });
});

describe("findLabArchetype", () => {
  const archetypes: LabArchetypeType[] = [
    {
      id: "dragapult-ex",
      name: "ドラパルトex",
      sprites: ["0887"],
      variants: [
        { id: "crushing-hammer", sprites: ["0887"] },
        { id: "blaziken-ex", sprites: ["0887", "0257"] },
      ],
    },
    { id: "gardevoir-ex", name: "サーナイトex", sprites: ["0282"], variants: [] },
    { id: "raging-bolt-ogerpon", name: "タケルライコex オーガポン", sprites: ["1021", "1017_teal"], variants: [] },
    { id: "raging-bolt-other", name: "タケルライコex その他", sprites: ["1021"], variants: [] },
  ];

  const opponent = (name: string, ids: string[] = []) => ({
    name,
    sprites: ids.map((id, index) => ({ id, position: index + 1 })),
  });

  it("名前が同じ種類に当てる(全角・半角、空白、大文字の違いはならす)", () => {
    expect(findLabArchetype(archetypes, opponent("ドラパルトｅｘ"))?.archetype.id).toBe("dragapult-ex");
    expect(findLabArchetype(archetypes, opponent(" サーナイト EX "))?.archetype.id).toBe(
      "gardevoir-ex",
    );
  });

  it("名前で決まらなければ、スプライトの組み合わせで当てる。型と一致すれば型まで決める", () => {
    expect(findLabArchetype(archetypes, opponent("ドラパ", ["0887", "0257"]))).toMatchObject({
      archetype: { id: "dragapult-ex" },
      variantId: "blaziken-ex",
    });
    // 並びが逆でも同じ組み合わせ
    expect(findLabArchetype(archetypes, opponent("", ["0257", "0887"]))?.variantId).toBe(
      "blaziken-ex",
    );
  });

  it("名前で種類が決まったときも、スプライトが型と一致すれば型まで決める", () => {
    expect(findLabArchetype(archetypes, opponent("ドラパルトex", ["0887", "0257"]))).toMatchObject({
      archetype: { id: "dragapult-ex" },
      variantId: "blaziken-ex",
    });
    // スプライトが別の種類のものでも、種類は名前を優先する(型は決めない)
    expect(findLabArchetype(archetypes, opponent("ドラパルトex", ["0282"]))).toMatchObject({
      archetype: { id: "dragapult-ex" },
      variantId: null,
    });
  });

  // バトラボには、同じ組み合わせを互いの型として持つ種類がある
  it("同じ組み合わせを持つ種類が2つあるときは、1体目が同じ種類に当てる", () => {
    const pair: LabArchetypeType[] = [
      {
        id: "greninja-ex",
        name: "ゲッコウガex",
        sprites: ["0658"],
        variants: [{ id: "mega-greninja-ex", sprites: ["0658", "0658_mega"] }],
      },
      {
        id: "mega-greninja-ex",
        name: "メガゲッコウガex",
        sprites: ["0658_mega"],
        variants: [{ id: "greninja-ex", sprites: ["0658_mega", "0658"] }],
      },
    ];

    expect(findLabArchetype(pair, opponent("ゲッコウガ", ["0658", "0658_mega"]))).toMatchObject({
      archetype: { id: "greninja-ex" },
      variantId: "mega-greninja-ex",
    });
    expect(findLabArchetype(pair, opponent("メガゲコ", ["0658_mega", "0658"]))).toMatchObject({
      archetype: { id: "mega-greninja-ex" },
      variantId: "greninja-ex",
    });
  });

  it("型のスプライトが種類と同じなら、型までは決めない", () => {
    expect(findLabArchetype(archetypes, opponent("ドラパ", ["0887"]))).toMatchObject({
      archetype: { id: "dragapult-ex" },
      variantId: null,
    });
  });

  it("組み合わせが無ければ、1体目が同じ種類が1つだけのときに当てる", () => {
    expect(findLabArchetype(archetypes, opponent("サナ", ["0282", "0700"]))?.archetype.id).toBe(
      "gardevoir-ex",
    );
    // 1体目が同じ種類が2つあるときは決めない
    expect(findLabArchetype(archetypes, opponent("ライコ", ["1021", "0006"]))).toBeNull();
  });

  it("名前もスプライトも当たらなければ null", () => {
    expect(findLabArchetype(archetypes, opponent("よく分からないデッキ"))).toBeNull();
    expect(findLabArchetype(archetypes, opponent("", ["0001"]))).toBeNull();
    expect(findLabArchetype([], opponent("ドラパルトex", ["0887"]))).toBeNull();
  });
});

describe("閉じた記録の保存", () => {
  it("記録IDを足し、重複させず、上限を超えたら古いものから捨てる", () => {
    let raw: string | null = null;
    raw = addNextStepDismissed(raw, "r1");
    raw = addNextStepDismissed(raw, "r2");
    raw = addNextStepDismissed(raw, "r1");

    expect(parseNextStepDismissed(raw)).toEqual(["r2", "r1"]);

    for (let i = 0; i < 60; i++) raw = addNextStepDismissed(raw, `x${i}`);
    const ids = parseNextStepDismissed(raw);
    expect(ids).toHaveLength(50);
    expect(ids).not.toContain("r1");
    expect(ids[ids.length - 1]).toBe("x59");
  });

  it("形の違う値は「無い」として扱う", () => {
    expect(parseNextStepDismissed(null)).toEqual([]);
    // cookie へは新しい数件だけを写す
    const stored = JSON.stringify(["a", "b", "c", "d", "e", "f"]);
    expect(nextStepDismissedCookieValue(stored)).toBe('["b","c","d","e","f"]');
    expect(parseNextStepDismissed("not json")).toEqual([]);
    expect(parseNextStepDismissed('{"a":1}')).toEqual([]);
    expect(parseNextStepDismissed('["r1", 2]')).toEqual(["r1"]);
  });
});

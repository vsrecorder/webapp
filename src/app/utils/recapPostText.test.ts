import { describe, expect, it } from "vitest";

import { EnvironmentType } from "@app/types/environment";
import { UserStatType } from "@app/types/user_stat";
import type { EventStampRow } from "@app/utils/eventStamps";
import {
  buildRecapAllPostText,
  buildRecapPostText,
  buildShareAllDescription,
  pickShareAllImageKinds,
  pickShareAllKinds,
  SHARE_ALL_MAX_IMAGES,
  shareAllLimit,
  X_MAX_IMAGES,
  type RecapCardKind,
  type RecapDeckListItem,
  type RecapPostContext,
} from "@app/utils/recapPostText";
import { buildYearMonthly } from "@app/utils/yearMonthly";

const environment = {
  id: "m6",
  title: "アビスアイ",
  from_date: "2026-09-16T00:00:00+09:00",
  to_date: "2026-11-30T00:00:00+09:00",
} as unknown as EnvironmentType;

const stat: UserStatType = {
  user_id: "u1",
  year_month: "",
  environment_id: "m6",
  season: "",
  regulation_id: "",
  total_records: 30,
  official_event_count: 21,
  tonamel_event_count: 3,
  unofficial_event_count: 2,
  total_matches: 90,
  wins: 50,
  losses: 40,
  win_rate: 50 / 90,
};

const eventStamps: EventStampRow[] = [
  { kind: "city", label: "シティリーグ", count: 2, star: true, iconUrl: null },
  { kind: "gym", label: "ジムバトル", count: 19, star: false, iconUrl: null },
  { kind: "tonamel", label: "Tonamel", count: 3, star: false, iconUrl: null },
  { kind: "unofficial", label: "自由形式", count: 2, star: false, iconUrl: null },
];

const ctx: RecapPostContext = {
  period: { kind: "environment", environment },
  stat,
  eventStamps,
};

describe("大会スタンプのポスト文", () => {
  it("合計と、カードと同じ格の順の内訳を書く(★はカードと同じ種類にだけ付ける)", () => {
    expect(buildRecapPostText("events", ctx)).toBe(
      [
        "『アビスアイ』環境で出場した大会は26回",
        "",
        "★シティリーグ 2回",
        "ジムバトル 19回",
        "Tonamel 3回",
        "自由形式 2回",
        "",
        "#バトレコ",
      ].join("\n"),
    );
  });

  it("月別では「〜に出場した」と書く", () => {
    expect(
      buildRecapPostText("events", {
        ...ctx,
        period: { kind: "month", yearMonth: "2026-08" },
      }).split("\n")[0],
    ).toBe("2026年8月に出場した大会は26回");
  });

  it("スタンプが無ければ全体のふりかえりの文にする(画像と食い違う文を出さない)", () => {
    expect(buildRecapPostText("events", { ...ctx, eventStamps: undefined })).toBe(
      buildRecapPostText("summary", ctx),
    );
  });

  it("まとめてシェアの文には、大会スタンプを載せるときだけ合計を1行で添える", () => {
    expect(buildRecapAllPostText(ctx, ["summary", "events"])).toContain(
      "出場した大会は26回",
    );
    expect(
      buildRecapAllPostText(ctx, ["summary", "deck", "opponent", "outro"]),
    ).not.toContain("出場した大会");
  });
});

describe("まとめてシェアを4枚に絞る", () => {
  it("4枚以内ならすべて載せる", () => {
    expect(pickShareAllKinds(["summary", "deck", "opponent", "outro"])).toEqual([
      "summary",
      "deck",
      "opponent",
      "outro",
    ]);
  });

  it("環境別(5枚)は締めを外す", () => {
    expect(pickShareAllKinds(["summary", "deck", "opponent", "events", "outro"])).toEqual(
      ["summary", "deck", "opponent", "events"],
    );
  });

  it("月別(6枚)は締めと連続記録を外し、並びは画面の順のまま", () => {
    const picked = pickShareAllKinds([
      "summary",
      "deck",
      "opponent",
      "events",
      "streak",
      "outro",
    ]);
    expect(picked).toEqual(["summary", "deck", "opponent", "events"]);
    expect(picked).toHaveLength(SHARE_ALL_MAX_IMAGES);
  });

  it("欠けているページがあれば、そのぶん後ろのページを載せる", () => {
    // 相手のデッキと大会スタンプが無い月(デッキ未登録・大会なし)
    expect(pickShareAllKinds(["summary", "deck", "streak", "outro"])).toEqual([
      "summary",
      "deck",
      "streak",
      "outro",
    ]);
  });

  it("載せないページの文はポスト文にも書かない(画像と食い違わせない)", () => {
    const withStreak: RecapPostContext = {
      ...ctx,
      period: { kind: "month", yearMonth: "2026-08" },
      streak: { current_weeks: 5, longest_weeks: 8 } as RecapPostContext["streak"],
    };
    const kinds = pickShareAllKinds([
      "summary",
      "deck",
      "opponent",
      "events",
      "streak",
      "outro",
    ]);

    expect(buildRecapAllPostText(withStreak, kinds)).not.toContain("週連続");
    expect(buildRecapAllPostText(withStreak, ["summary", "streak", "outro"])).toContain(
      "5週連続で記録中",
    );
  });

  it("説明文は、絞ったときだけ外したページとその出し方を書く", () => {
    expect(
      buildShareAllDescription(
        ["summary", "deck", "outro"],
        ["summary", "deck", "outro"],
      ),
    ).toBe("3枚すべてを画像にして、ポスト文と一緒にシェアできます。");
    expect(
      buildShareAllDescription(
        ["summary", "deck", "opponent", "events", "streak", "outro"],
        ["summary", "deck", "opponent", "events"],
      ),
    ).toBe(
      "4枚を画像にして、ポスト文と一緒にシェアできます。" +
        "連続記録・締めのページは含めていません（1枚ずつのシェアから出せます）。",
    );
  });
});

describe("年のレポートのポスト文", () => {
  const yearStat: UserStatType = { ...stat, environment_id: "", year: "2026" };

  const deckItem = (name: string, count: number, wins: number, losses: number) =>
    ({
      deck_id: name,
      name,
      count,
      wins,
      losses,
      win_rate: wins + losses > 0 ? wins / (wins + losses) : 0,
      pokemon_sprites: [],
    }) as unknown as RecapDeckListItem["deck"];

  const yearCtx: RecapPostContext = {
    period: { kind: "year", year: "2026" },
    stat: yearStat,
    eventStamps,
    monthly: buildYearMonthly("2026", [
      { year_month: "2026-03", total_matches: 30, wins: 18, losses: 12, win_rate: 0.6 },
      { year_month: "2026-07", total_matches: 60, wins: 32, losses: 28, win_rate: 32 / 60 },
    ]),
    memorableEvents: [
      {
        record_id: "r1",
        event_date: "2026-07-19",
        title: "シティリーグ シーズン4",
        type_label: "シティリーグ",
        venue_label: "カードショップ",
        icon_url: null,
        star: true,
        wins: 5,
        losses: 2,
        draws: 0,
        placement: { name: "ベスト16", color: "#FFB900", text_color: "#461901" },
      },
      {
        record_id: "r2",
        event_date: "2026-03-08",
        title: "ジムバトル",
        type_label: "ジムバトル",
        venue_label: "",
        icon_url: null,
        star: false,
        wins: 3,
        losses: 0,
        draws: 1,
        placement: null,
      },
    ],
    deckLists: [
      { kind: "decklist1", rank: 1, deck: deckItem("ドラパルト", 40, 25, 15), code: "aaaaaa-bbbbbb-cccccc" },
      { kind: "decklist2", rank: 2, deck: deckItem("  ", 20, 9, 10), code: "dddddd-eeeeee-ffffff" },
    ],
  };

  it("月ごとの対戦数は、いちばん対戦した月と対戦した月の数を書く", () => {
    expect(buildRecapPostText("months", yearCtx)).toBe(
      [
        "2026年の月ごとの対戦数",
        "",
        "いちばん対戦したのは7月（60戦）",
        "2か月で90戦を記録しました",
        "",
        "#バトレコ",
      ].join("\n"),
    );
  });

  it("思い出の大会は、カードと同じ順に大会名・勝敗・順位のタグを書く", () => {
    expect(buildRecapPostText("memories", yearCtx)).toBe(
      [
        "2026年の思い出の大会",
        "",
        "シティリーグ シーズン4 5勝2敗（ベスト16）",
        "ジムバトル 3勝0敗1分",
        "",
        "#バトレコ",
      ].join("\n"),
    );
  });

  it("デッキのレシピは、何番目に使ったデッキかと成績を書く(名前が空なら代わりの名前)", () => {
    expect(buildRecapPostText("decklist1", yearCtx)).toBe(
      [
        "2026年にいちばん使ったデッキは『ドラパルト』",
        "",
        "40戦 25勝15敗（勝率 62.5%）",
        "",
        "#バトレコ",
      ].join("\n"),
    );
    expect(buildRecapPostText("decklist2", yearCtx).split("\n").slice(0, 3)).toEqual([
      "2026年に2番目に使ったデッキは『名前のないデッキ』",
      "",
      "20戦 9勝10敗1分（勝率 47.4%）",
    ]);
  });

  it("材料が無いページは全体のふりかえりの文にする(画像と食い違う文を出さない)", () => {
    const summary = buildRecapPostText("summary", yearCtx);
    expect(buildRecapPostText("months", { ...yearCtx, monthly: undefined })).toBe(summary);
    expect(
      buildRecapPostText("months", { ...yearCtx, monthly: buildYearMonthly("2026", []) }),
    ).toBe(summary);
    expect(buildRecapPostText("memories", { ...yearCtx, memorableEvents: [] })).toBe(summary);
    // レシピの無い順位は、相棒デッキも無いので全体の文になる
    expect(buildRecapPostText("decklist3", yearCtx)).toBe(summary);
  });

  it("締めは翌年を名指しする", () => {
    expect(buildRecapPostText("outro", yearCtx)).toBe(
      ["2026年、90戦を記録しました", "", "2027年も1戦ずつ", "", "#バトレコ"].join("\n"),
    );
  });

  // 年のレポートの画面の順(UserReport の並び)
  const yearKinds: RecapCardKind[] = [
    "summary",
    "months",
    "deck",
    "decklist1",
    "decklist2",
    "decklist3",
    "opponent",
    "memories",
    "events",
    "streak",
    "outro",
  ];

  it("まとめてシェアは、まとめ・相棒デッキ・いちばん使ったデッキのレシピ・思い出の大会を残す", () => {
    expect(pickShareAllKinds(yearKinds)).toEqual(["summary", "deck", "decklist1", "memories"]);
  });

  it("年のレポートの画像は、締めのほかの全部のページを画面の順のまま載せる", () => {
    const allKinds: RecapCardKind[] = [
      "summary",
      "months",
      "deck",
      "decklist1",
      "decklist2",
      "decklist3",
      "opponent",
      "matchup",
      "winstreak",
      "memories",
      "trophies",
      "events",
      "streak",
      "outro",
    ];
    const picked = pickShareAllImageKinds(allKinds, { kind: "year", year: "2026" });

    expect(picked).toEqual(allKinds.slice(0, -1));
    expect(picked).not.toContain("outro");
    expect(allKinds.length).toBeLessThanOrEqual(X_MAX_IMAGES);
    expect(buildShareAllDescription(allKinds, picked)).toBe(
      "13枚を画像にして、ポスト文と一緒にシェアできます。" +
        "締めのページは含めていません（1枚ずつのシェアから出せます）。" +
        "X に5枚以上を付けるには、最新版の X アプリが必要です。",
    );
  });

  it("年のレポートは、ページが4枚以内でも締めを載せない", () => {
    expect(
      pickShareAllImageKinds(["summary", "months", "deck", "outro"], {
        kind: "year",
        year: "2026",
      }),
    ).toEqual(["summary", "months", "deck"]);
  });

  it("年のほかのレポートは、これまでどおり4枚に絞る", () => {
    const month = { kind: "month", yearMonth: "2026-08" } as const;
    expect(shareAllLimit(month)).toBe(SHARE_ALL_MAX_IMAGES);
    expect(
      pickShareAllImageKinds(["summary", "deck", "opponent", "events", "outro"], month),
    ).toEqual(["summary", "deck", "opponent", "events"]);
    expect(pickShareAllImageKinds(["summary", "deck", "outro"], month)).toEqual([
      "summary",
      "deck",
      "outro",
    ]);
  });

  it("思い出の大会やレシピが無い年は、月ごとの対戦数・相手のデッキの順に繰り上げる", () => {
    expect(
      pickShareAllKinds(["summary", "months", "deck", "opponent", "events", "outro"]),
    ).toEqual(["summary", "months", "deck", "opponent"]);
  });

  it("まとめてシェアの文には、思い出の大会を載せるときだけいちばん上の大会を添える", () => {
    const picked = pickShareAllKinds(yearKinds);
    const text = buildRecapAllPostText(yearCtx, picked);
    expect(text.split("\n")[0]).toBe("2026年のバトルレポート");
    expect(text).toContain("思い出の大会は『シティリーグ シーズン4』");
    // 載せていない大会スタンプには触れない
    expect(text).not.toContain("出場した大会");
    expect(buildRecapAllPostText(yearCtx, ["summary", "months"])).not.toContain("思い出の大会");
  });

  // 相性・最長の連勝・入賞のまとめ(年だけのページ)
  const opponentDeck = (name: string, wins: number, losses: number) => ({
    deck_info: name,
    count: wins + losses,
    usage_rate: 0,
    wins,
    losses,
    win_rate: wins / (wins + losses),
    pokemon_sprites: [],
  });
  const richCtx: RecapPostContext = {
    ...yearCtx,
    matchups: { best: opponentDeck("ドラパルト", 8, 2), worst: opponentDeck("サーナイト", 2, 6) },
    winStreak: {
      streak: { count: 8, from_date: "2026-09-01", to_date: "2026-09-20" },
      busiestDay: { date: "2026-07-19", total_matches: 12, wins: 8, losses: 4 },
    },
    trophies: {
      placements: [
        { rank: 0, name: "🥇 優勝", color: "#FFB900", text_color: "#461901", count: 3 },
        { rank: 4, name: "ベスト16", color: "#00BC7D", text_color: "#FFFFFF", count: 2 },
      ],
      total: 5,
      perfect_events: 4,
      official_cityleague: 2,
    },
  };

  it("相性は、いちばん勝てた相手といちばん苦戦した相手を勝敗つきで書く", () => {
    expect(buildRecapPostText("matchup", richCtx)).toBe(
      [
        "2026年の相性",
        "",
        "いちばん勝てた相手は『ドラパルト』8勝2敗（勝率 80.0%）",
        "いちばん苦戦した相手は『サーナイト』2勝6敗（勝率 25.0%）",
        "",
        "#バトレコ",
      ].join("\n"),
    );
  });

  it("最長の連勝は、期間といちばん対戦した日を添える", () => {
    expect(buildRecapPostText("winstreak", richCtx)).toBe(
      [
        "2026年の最長の連勝は8連勝",
        "",
        "9月1日〜9月20日",
        "いちばん対戦した日は7月19日（12戦 8勝4敗）",
        "",
        "#バトレコ",
      ].join("\n"),
    );
  });

  it("入賞のまとめは、順位ごとの回数と全勝した大会を書く", () => {
    expect(buildRecapPostText("trophies", richCtx)).toBe(
      [
        "2026年の入賞は5回",
        "",
        "🥇 優勝 3回",
        "ベスト16 2回",
        "全勝した大会 4回",
        "",
        "#バトレコ",
      ].join("\n"),
    );
  });

  it("入賞が無く全勝だけの人には、全勝の回数を書く", () => {
    const perfectOnly: RecapPostContext = {
      ...yearCtx,
      trophies: { placements: [], total: 0, perfect_events: 2, official_cityleague: 0 },
    };

    expect(buildRecapPostText("trophies", perfectOnly).split("\n")[0]).toBe(
      "2026年、全勝した大会は2回",
    );
    expect(buildRecapAllPostText(perfectOnly, ["summary", "trophies"])).toContain(
      "全勝した大会は2回",
    );
  });

  it("材料の無い年だけのページは全体のふりかえりの文にする", () => {
    const summary = buildRecapPostText("summary", yearCtx);
    expect(buildRecapPostText("matchup", yearCtx)).toBe(summary);
    expect(buildRecapPostText("winstreak", yearCtx)).toBe(summary);
    expect(buildRecapPostText("trophies", yearCtx)).toBe(summary);
  });

  it("入賞のある年のまとめてシェアは、まとめ・相棒デッキ・思い出の大会・入賞のまとめを残す", () => {
    const kinds: RecapCardKind[] = [
      "summary",
      "months",
      "deck",
      "decklist1",
      "opponent",
      "matchup",
      "winstreak",
      "memories",
      "trophies",
      "events",
      "streak",
      "outro",
    ];
    const picked = pickShareAllKinds(kinds);

    expect(picked).toEqual(["summary", "deck", "memories", "trophies"]);
    const text = buildRecapAllPostText(richCtx, picked);
    expect(text).toContain("入賞は5回（🥇 優勝 3回）");
    // 載せていないページには触れない
    expect(text).not.toContain("連勝");
    expect(text).not.toContain("いちばん勝てた相手");
  });

  it("入賞も思い出の大会も無い年は、レシピ・最長の連勝の順に繰り上げる", () => {
    expect(
      pickShareAllKinds(["summary", "deck", "decklist1", "opponent", "matchup", "winstreak", "outro"]),
    ).toEqual(["summary", "deck", "decklist1", "winstreak"]);
  });

  it("年の連続記録は、最長を主役にしたときは最長の週数を書く", () => {
    const longest: RecapPostContext = {
      ...yearCtx,
      streak: { current_weeks: 3, longest_weeks: 12 } as RecapPostContext["streak"],
      streakVariant: "longest",
    };

    expect(buildRecapPostText("streak", longest)).toBe(
      ["最長12週連続で記録しました", "", "いまは 3週連続", "", "#バトレコ"].join("\n"),
    );
    expect(buildRecapAllPostText(longest, ["summary", "streak"])).toContain("最長12週連続で記録");

    // 途切れている人には「いまは」を書かない
    const broken: RecapPostContext = {
      ...longest,
      streak: { current_weeks: 0, longest_weeks: 12 } as RecapPostContext["streak"],
    };
    expect(buildRecapPostText("streak", broken)).toBe(
      ["最長12週連続で記録しました", "", "#バトレコ"].join("\n"),
    );
    expect(buildRecapAllPostText(broken, ["summary", "streak"])).not.toContain("記録中");
  });

  it("絞ったときの説明は、外した年のページも名前で書く", () => {
    expect(buildShareAllDescription(yearKinds, pickShareAllKinds(yearKinds))).toContain(
      "月ごとの対戦数・2番目に使ったデッキのレシピ・3番目に使ったデッキのレシピ・相手のデッキ・大会スタンプ・連続記録・締めのページは含めていません",
    );
  });
});

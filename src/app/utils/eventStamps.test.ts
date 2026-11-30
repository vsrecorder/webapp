import { describe, expect, it } from "vitest";

import { EnvironmentType } from "@app/types/environment";
import { UserStatType } from "@app/types/user_stat";
import {
  buildEventStampRows,
  chooseStampLayout,
  eventStampsForReport,
  eventVenueKey,
  limitEventStampRows,
  MAX_STAMP_ROWS,
  stampRowsHeight,
  stampsToDraw,
  STAMP_ROWS_MAX_HEIGHT,
  totalEventStamps,
  type EventStampRow,
} from "@app/utils/eventStamps";

function stat(overrides: Partial<UserStatType>): UserStatType {
  return {
    user_id: "u1",
    year_month: "",
    environment_id: "env1",
    season: "",
    regulation_id: "",
    total_records: 0,
    official_event_count: 0,
    tonamel_event_count: 0,
    unofficial_event_count: 0,
    total_matches: 0,
    wins: 0,
    losses: 0,
    win_rate: 0,
    ...overrides,
  };
}

function row(
  kind: EventStampRow["kind"],
  count: number,
  label: string = kind,
): EventStampRow {
  return { kind, label, count, star: false, iconUrl: null };
}

describe("buildEventStampRows", () => {
  it("上流が内訳を返さない(古い)ときは null", () => {
    expect(buildEventStampRows(stat({ official_event_count: 3 }))).toBeNull();
  });

  it("参加した大会が無ければ空", () => {
    expect(buildEventStampRows(stat({ official_event_types: [] }))).toEqual([]);
  });

  it("回数ではなく舞台の格の順に並べ、Tonamel・自由形式は最後に置く", () => {
    const rows = buildEventStampRows(
      stat({
        official_event_count: 21,
        tonamel_event_count: 3,
        unofficial_event_count: 2,
        official_event_types: [
          { type_id: 4, title: "ジムバトル", count: 14 },
          { type_id: 3, title: "トレーナーズリーグ（オープンリーグ）", count: 4 },
          { type_id: 2, title: "シティリーグ シーズン1", count: 2 },
          { type_id: 1, title: "チャンピオンズリーグ2026 福岡", count: 1 },
        ],
      }),
    );

    expect(rows?.map((r) => [r.label, r.count, r.star])).toEqual([
      ["チャンピオンズリーグ", 1, true],
      ["シティリーグ", 2, true],
      ["トレーナーズリーグ", 4, false],
      ["ジムバトル", 14, false],
      ["Tonamel", 3, false],
      ["自由形式", 2, false],
    ]);
    expect(totalEventStamps(rows ?? [])).toBe(26);
  });

  it("同じ種類に入る別タイトルはまとめて数え、アイコンは記録カードと同じものを使う", () => {
    const rows = buildEventStampRows(
      stat({
        official_event_count: 5,
        official_event_types: [
          { type_id: 4, title: "ジムバトル", count: 3 },
          { type_id: 4, title: "ジムバトル／小学生以下", count: 2 },
        ],
      }),
    );

    expect(rows).toHaveLength(1);
    expect(rows?.[0]).toMatchObject({ kind: "gym", label: "ジムバトル", count: 5 });
    expect(rows?.[0].iconUrl).toMatch(/\/gym\.png$/);
  });

  it("種類の決まらない公式イベントは「その他の公式イベント」に汎用のアイコンで入れる", () => {
    const rows = buildEventStampRows(
      stat({
        official_event_count: 2,
        official_event_types: [
          { type_id: 7, title: "ポケモンカードゲーム教室", count: 1 },
          { type_id: 4, title: "マイジムNo.1決定戦", count: 1 },
        ],
      }),
    );

    expect(rows).toEqual([
      expect.objectContaining({
        kind: "official_other",
        label: "その他の公式イベント",
        count: 2,
      }),
    ]);
    expect(rows?.[0].iconUrl).toMatch(/\/pokemon_card_game\.png$/);
  });

  it("内訳の合計が公式イベント数に足りなければ、差を「その他の公式イベント」に入れて合計を合わせる", () => {
    const rows = buildEventStampRows(
      stat({
        official_event_count: 4,
        official_event_types: [{ type_id: 4, title: "ジムバトル", count: 3 }],
      }),
    );

    expect(rows?.map((r) => [r.kind, r.count])).toEqual([
      ["gym", 3],
      ["official_other", 1],
    ]);
  });

  it("大型大会・シティリーグだけが★になる", () => {
    const rows = buildEventStampRows(
      stat({
        official_event_count: 4,
        official_event_types: [
          { type_id: 1, title: "ポケモンジャパンチャンピオンシップス2026", count: 1 },
          { type_id: 1, title: "スクランブルバトル（ソロバトル）", count: 1 },
          { type_id: 2, title: "シティリーグ シーズン2", count: 1 },
          { type_id: 3, title: "トレーナーズリーグ", count: 1 },
        ],
      }),
    );

    expect(rows?.map((r) => [r.kind, r.star])).toEqual([
      ["pjcs", true],
      ["scramble", true],
      ["city", true],
      ["trainers", false],
    ]);
  });
});

// 本番の official_events(2025-06〜2026-11)に実在するタイトルで確かめる
describe("buildEventStampRows: 大型大会(type 1)の扱い", () => {
  const rowsOf = (titles: { type_id: number; title: string }[]) =>
    buildEventStampRows(
      stat({
        official_event_count: titles.length,
        official_event_types: titles.map((t) => ({ ...t, count: 1 })),
      }),
    ) ?? [];

  it("CL・PJCS・スクランブルバトル以外の type 1(教室・体験会など)は★にせず「その他」に入れる", () => {
    const rows = rowsOf([
      { type_id: 1, title: "ステップアップ教室_2026年11月【埼玉県富士見市開催分】" },
      { type_id: 1, title: "「ポケモンカードゲーム 30th CELEBRATION EVENT」大阪会場" },
      {
        type_id: 1,
        title:
          "【7月】19日（日）開催分_コロツアー2026夏 「ヒカキン道場！ポケカ入門バトル」（イオンモール今治新都市）",
      },
      // type 1 で「シティリーグ」を含むが、シティリーグそのものではない
      {
        type_id: 1,
        title: "ポケモンカードゲーム ジャッジセミナーinシティリーグ出張版 大阪",
      },
    ]);

    expect(rows.map((r) => [r.kind, r.count, r.star])).toEqual([
      ["official_other", 4, false],
    ]);
  });

  it("大会名を含む付帯イベント(サイドイベント・ジャッジ募集など)は★にしない", () => {
    const rows = rowsOf([
      {
        type_id: 1,
        title: "ポケモンカードゲーム チャンピオンズリーグ2026 福岡 サイドイベント",
      },
      {
        type_id: 1,
        title: "ポケモンカードゲーム チャンピオンズリーグ2026 福岡 ティーチング",
      },
      { type_id: 1, title: "チャンピオンズリーグ2026 愛知 Dec.  4連勝チャレンジ" },
      { type_id: 1, title: "『チャンピオンズリーグ2027横浜』　　ジャッジ稼働" },
      {
        type_id: 1,
        title:
          "「ポケモンジャパンチャンピオンシップス2026」カードゲーム部門ボランティアジャッジ募集",
      },
      {
        type_id: 1,
        title: "【8月】ポケモンカード ジャッジセミナーinスクランブルバトル愛知",
      },
      { type_id: 1, title: "【テストイベント】スクランブルバトル・トリオ戦想定" },
    ]);

    expect(rows.map((r) => [r.kind, r.count, r.star])).toEqual([
      ["official_other", 7, false],
    ]);
  });

  it("CL・PJCS は1日目/2日目に分かれた公式イベントを開催地ごとに1回と数える", () => {
    const rows = rowsOf([
      // マスターの予選と Day2(同じ大会の続き)
      { type_id: 1, title: "チャンピオンズリーグ2026 横浜 マスターリーグ" },
      { type_id: 1, title: "チャンピオンズリーグ2026 横浜 マスターリーグDay2" },
      // 2027 からの呼び方(1日目予選 → 本戦)
      { type_id: 1, title: "チャンピオンズリーグ2027 横浜 マスターリーグ 1日目予選" },
      { type_id: 1, title: "チャンピオンズリーグ2027 横浜 マスターリーグ 本戦" },
      // 同じ年・県でも Dec. と May は別の大会
      {
        type_id: 1,
        title:
          "チャンピオンズリーグ2026 愛知 Dec. シニアリーグ 1日目大会【2025年12月6日（土）開催】",
      },
      { type_id: 1, title: "チャンピオンズリーグ2026 愛知 May マスターリーグ" },
      {
        type_id: 1,
        title: "ポケモンジャパンチャンピオンシップス2026 カードゲーム部門 マスターリーグ",
      },
      {
        type_id: 1,
        title:
          "ポケモンジャパンチャンピオンシップス2026 カードゲーム部門 マスターリーグ Day2",
      },
    ]);

    expect(rows.map((r) => [r.kind, r.count, r.star])).toEqual([
      ["pjcs", 1, true],
      ["championsleague", 4, true],
    ]);
  });

  it("スクランブルバトルのソロとトリオは別の大会として数える", () => {
    const rows = rowsOf([
      { type_id: 1, title: "ポケモンカードゲーム スクランブルバトル 大阪（ソロバトル）" },
      {
        type_id: 1,
        title: "ポケモンカードゲーム スクランブルバトル 大阪（トリオバトル）",
      },
    ]);

    expect(rows.map((r) => [r.kind, r.count, r.star])).toEqual([["scramble", 2, true]]);
  });
});

describe("eventVenueKey", () => {
  it("リーグ区分より後ろと【】の注記を落として開催地までにする", () => {
    expect(eventVenueKey("チャンピオンズリーグ2026 横浜 マスターリーグDay2")).toBe(
      "チャンピオンズリーグ2026 横浜",
    );
    expect(
      eventVenueKey(
        "チャンピオンズリーグ2026 愛知 Dec. シニアリーグ 1日目大会【2025年12月6日（土）開催】",
      ),
    ).toBe("チャンピオンズリーグ2026 愛知 Dec.");
    expect(
      eventVenueKey(
        "ポケモンジャパンチャンピオンシップス2026 カードゲーム部門 マスターリーグ Day2",
      ),
    ).toBe("ポケモンジャパンチャンピオンシップス2026 カードゲーム部門");
  });
});

describe("limitEventStampRows", () => {
  it("上限以内ならそのまま", () => {
    const rows = [row("gym", 3), row("tonamel", 1)];
    expect(limitEventStampRows(rows)).toBe(rows);
  });

  it("上限を超えたら、★と回数の多い行を残し、残りを最後の1行にまとめる(並びは格の順のまま)", () => {
    const star = (kind: EventStampRow["kind"], count: number, label: string) => ({
      ...row(kind, count, label),
      star: true,
    });
    const rows = [
      star("pjcs", 1, "PJCS"),
      star("championsleague", 2, "チャンピオンズリーグ"),
      star("city", 12, "シティリーグ"),
      row("trainers", 35, "トレーナーズリーグ"),
      row("megawinter", 10, "MEGAウインターリーグ"),
      // 格は低いが回数はいちばん多い。まとめ行に消えてはいけない
      row("gym", 100, "ジムバトル"),
      row("tonamel", 41, "Tonamel"),
      row("unofficial", 33, "自由形式"),
    ];

    const limited = limitEventStampRows(rows);

    expect(limited).toHaveLength(MAX_STAMP_ROWS);
    expect(limited.map((r) => r.label)).toEqual([
      "PJCS",
      "チャンピオンズリーグ",
      "シティリーグ",
      "ジムバトル",
      "Tonamel",
      "ほか3種類",
    ]);
    expect(limited[MAX_STAMP_ROWS - 1]).toEqual({
      kind: "rest",
      label: "ほか3種類",
      count: 35 + 10 + 33,
      star: false,
      iconUrl: null,
    });
    // まとめても合計は変わらない
    expect(totalEventStamps(limited)).toBe(totalEventStamps(rows));
  });

  it("同じ回数なら格の高い行を残す", () => {
    const rows = [
      row("trainers", 2, "トレーナーズリーグ"),
      row("megawinter", 2, "MEGAウインターリーグ"),
      row("gym", 2, "ジムバトル"),
      row("organizer", 2, "公認自主イベント"),
      row("official_other", 2, "その他の公式イベント"),
      row("tonamel", 2, "Tonamel"),
      row("unofficial", 2, "自由形式"),
    ];

    expect(limitEventStampRows(rows).map((r) => r.kind)).toEqual([
      "trainers",
      "megawinter",
      "gym",
      "organizer",
      "official_other",
      "rest",
    ]);
  });
});

describe("chooseStampLayout / stampsToDraw", () => {
  it("回数が少なければ最も大きいスタンプを使う", () => {
    const layout = chooseStampLayout([row("city", 2), row("gym", 14), row("tonamel", 3)]);
    expect(layout.size).toBe(40);
    expect(layout.perLine).toBe(13);
  });

  it("行が多くどれも2段になるほど回数が多ければ、小さいスタンプに落として高さの上限に収める", () => {
    const rows = Array.from({ length: MAX_STAMP_ROWS }, () => row("gym", 40));

    const layout = chooseStampLayout(rows);

    expect(layout.size).toBeLessThan(40);
    expect(stampRowsHeight(rows, layout)).toBeLessThanOrEqual(STAMP_ROWS_MAX_HEIGHT);
  });

  it("どの大きさでも、上限の行数なら高さの上限を超えない", () => {
    for (const count of [1, 13, 14, 30, 100, 1000]) {
      const rows = Array.from({ length: MAX_STAMP_ROWS }, () => row("gym", count));
      expect(stampRowsHeight(rows, chooseStampLayout(rows))).toBeLessThanOrEqual(
        STAMP_ROWS_MAX_HEIGHT,
      );
    }
  });

  it("2段に収まらない回数は、札の2つぶんを空けて残りを「+N」にまとめる", () => {
    const layout = chooseStampLayout([row("gym", 60)]);
    const capacity = layout.perLine * layout.maxLines;

    expect(stampsToDraw(capacity, layout)).toEqual({ drawn: capacity, overflow: 0 });
    expect(stampsToDraw(60, layout)).toEqual({
      drawn: capacity - 2,
      overflow: 60 - (capacity - 2),
    });
  });
});

describe("eventStampsForReport", () => {
  const withEvents = stat({
    official_event_count: 2,
    official_event_types: [{ type_id: 4, title: "ジムバトル", count: 2 }],
  });
  const environment = {
    id: "m6",
    title: "アビスアイ",
    from_date: "2026-09-16T00:00:00+09:00",
    to_date: "2026-11-30T00:00:00+09:00",
  } as unknown as EnvironmentType;

  it("環境別と月別のレポートには出す", () => {
    expect(
      eventStampsForReport(withEvents, { kind: "environment", environment }),
    ).toHaveLength(1);
    expect(
      eventStampsForReport(withEvents, { kind: "month", yearMonth: "2026-08" }),
    ).toHaveLength(1);
  });

  it("週別のレポートには出さない", () => {
    expect(
      eventStampsForReport(withEvents, { kind: "week", week: "2026-08-17" }),
    ).toBeNull();
  });

  it("上流が内訳を返さないときと、大会に出ていないときは出さない", () => {
    const month = { kind: "month", yearMonth: "2026-08" } as const;
    expect(eventStampsForReport(stat({ official_event_count: 2 }), month)).toBeNull();
    expect(eventStampsForReport(stat({ official_event_types: [] }), month)).toBeNull();
  });

  it("行数の上限に収めて返す", () => {
    const many = stat({
      official_event_count: 4,
      tonamel_event_count: 1,
      unofficial_event_count: 1,
      official_event_types: [
        { type_id: 2, title: "シティリーグ シーズン1", count: 1 },
        { type_id: 3, title: "トレーナーズリーグ", count: 1 },
        { type_id: 4, title: "ジムバトル", count: 1 },
        { type_id: 6, title: "自主大会", count: 1 },
        { type_id: 7, title: "ポケモンカードゲーム教室", count: 1 },
      ],
    });
    // 7種類 → 6行(最後がまとめ行)
    const rows = eventStampsForReport(many, { kind: "month", yearMonth: "2026-08" });
    expect(rows).toHaveLength(MAX_STAMP_ROWS);
    expect(rows?.[MAX_STAMP_ROWS - 1].kind).toBe("rest");
  });
});

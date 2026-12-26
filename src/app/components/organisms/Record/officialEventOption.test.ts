import { describe, expect, it } from "vitest";

import {
  matchesOfficialEvent,
  toOfficialEventOption,
} from "@app/components/organisms/Record/officialEventOption";
import { RecordCreateOfficialEventType } from "@app/types/official_event";

// 一覧が返す1件。個々のテストで見たいフィールドだけ上書きする
function makeEvent(
  overrides: Partial<RecordCreateOfficialEventType> = {},
): RecordCreateOfficialEventType {
  return {
    id: 1,
    title: "【ポケモンカードジム】ポケモンカードゲーム　ジムバトル",
    address: "東京都町田市原町田1-1-1",
    venue: "",
    date: new Date("2026-09-21T00:00:00Z"),
    // JST の 13:00 〜 16:00
    started_at: new Date("2026-09-21T04:00:00Z"),
    ended_at: new Date("2026-09-21T07:00:00Z"),
    type_id: 4,
    shop_name: "カードショップ町田店",
    league_id: 1411,
    league_title: "その他",
    ...overrides,
  };
}

describe("toOfficialEventOption の絞り込み文字列", () => {
  it("住所・会場名・開催時刻で引ける", () => {
    const option = toOfficialEventOption(makeEvent());

    // プレースホルダの「例）町田市」は住所での検索を指している
    expect(option.label).toContain("町田市");
    expect(option.label).toContain("カードショップ町田店");
    expect(option.label).toContain("13:00 ~ 16:00");
  });

  it("タイトルはかな入力のままでも引ける", () => {
    const option = toOfficialEventOption(
      makeEvent({ title: "【〇〇店】ポケモンカードゲーム　シティリーグ", type_id: 2 }),
    );

    // 店舗名の接頭辞は cleanOfficialEventTitle が落とす
    expect(option.title).toBe("シティリーグ");
    expect(matchesOfficialEvent(option, "してぃりーぐ")).toBe(true);
    expect(matchesOfficialEvent(option, "じむばとる")).toBe(false);
  });

  it("トレーナーズリーグは通称でも引ける", () => {
    const option = toOfficialEventOption(
      makeEvent({ title: "ポケモンカードゲーム　トレーナーズリーグ", type_id: 3 }),
    );

    expect(matchesOfficialEvent(option, "とれり")).toBe(true);
    expect(matchesOfficialEvent(option, "トレリ")).toBe(true);
  });

  it("全角・半角、大文字・小文字を区別しない", () => {
    const option = toOfficialEventOption(
      makeEvent({ shop_name: "ＴＳＵＴＡＹＡ 町田店", address: "東京都町田市原町田１－２－３" }),
    );

    for (const input of ["tsutaya", "TSUTAYA町田", "ｔｓｕｔａｙａ", "原町田1-2", "ｼﾞﾑﾊﾞﾄﾙ", " 町田市 ", ""]) {
      expect(matchesOfficialEvent(option, input), input).toBe(true);
    }
    expect(matchesOfficialEvent(option, "渋谷")).toBe(false);
  });
});

describe("toOfficialEventOption の表示", () => {
  it("店舗名が無いイベントは会場名を主催者として出す", () => {
    const option = toOfficialEventOption(
      makeEvent({ shop_name: "", venue: "町田市民ホール" }),
    );

    expect(option.shop_name).toBe("町田市民ホール");
    expect(option.label).toContain("町田市民ホール");
  });

  it("開始・終了が未設定(JSTの0時)なら時刻を出さない", () => {
    const option = toOfficialEventOption(
      makeEvent({
        started_at: new Date("2026-09-20T15:00:00Z"),
        ended_at: new Date("2026-09-20T15:00:00Z"),
      }),
    );

    expect(option.event_time).toBe("");
    expect(option.event_datetime).toBe("2026年9月21日(月) ");
  });

  it("種別に応じたアイコンと代替テキストを持つ", () => {
    const gym = toOfficialEventOption(makeEvent());
    expect(gym.image_src).toMatch(/gym\.png$/);
    expect(gym.image_alt).toBe("ジムバトル");

    const city = toOfficialEventOption(
      makeEvent({ title: "【〇〇店】ポケモンカードゲーム　シティリーグ", type_id: 2 }),
    );
    expect(city.image_src).toMatch(/city\.png$/);
    expect(city.image_alt).toBe("シティリーグ");

    // 判定できない種別はポケモンカードゲームのアイコンへ倒す
    const other = toOfficialEventOption(makeEvent({ title: "なにかの催し", type_id: 99 }));
    expect(other.image_src).toMatch(/pokemon_card_game\.png$/);
    expect(other.image_alt).toBe("ポケモンカードゲーム");
  });
});

describe("toOfficialEventOption のリーグ区分", () => {
  it("トレーナーズリーグは区分を持ち、区分名でも引ける", () => {
    const option = toOfficialEventOption(
      makeEvent({
        title: "【26/11】ポケモンカードジム　トレーナーズリーグ（シニアリーグ）",
        type_id: 3,
        league_title: "シニア",
      }),
    );

    // タイトルからは区分の注記が消えるので、区分は league で持つ
    expect(option.title).toBe("トレーナーズリーグ");
    expect(option.league).toBe("シニア");
    expect(option.label).toContain("シニア");
    expect(matchesOfficialEvent(option, "しにあ")).toBe(true);
  });

  it("区分の無いイベント(その他)は表示しない", () => {
    const option = toOfficialEventOption(makeEvent());

    expect(option.league).toBe("");
  });
});

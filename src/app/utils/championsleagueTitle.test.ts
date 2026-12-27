import { describe, expect, it } from "vitest";

import {
  championsleagueLeaguePageTitle,
  championsleagueScheduleTitle,
  championsleagueSocialTitle,
} from "@app/utils/championsleagueTitle";

describe("championsleagueScheduleTitle", () => {
  it("代表の区分の優勝デッキが分かれば、区分名を添えて大会名のすぐ後ろに置く", () => {
    expect(
      championsleagueScheduleTitle("チャンピオンズリーグ2027 千葉 ", {
        leagueTitle: "マスター",
        deckName: "ドラパルトex(クラッシュハンマー型)",
      }),
    ).toBe("チャンピオンズリーグ2027 千葉 マスター優勝はドラパルトex(クラッシュハンマー型)｜結果・入賞デッキ");
  });

  it("区分名が無ければ「優勝は」だけにする", () => {
    expect(
      championsleagueScheduleTitle("ポケモンジャパンチャンピオンシップス2026", {
        leagueTitle: "",
        deckName: "サーナイトex",
      }),
    ).toBe("ポケモンジャパンチャンピオンシップス2026 優勝はサーナイトex｜結果・入賞デッキ");
  });

  it("優勝デッキを呼べないときは、これまでの形にする", () => {
    const plain = "チャンピオンズリーグ2027 千葉 結果・優勝デッキ";

    expect(championsleagueScheduleTitle("チャンピオンズリーグ2027 千葉", null)).toBe(plain);
    expect(
      championsleagueScheduleTitle("チャンピオンズリーグ2027 千葉", { leagueTitle: "マスター", deckName: "" }),
    ).toBe(plain);
  });
});

describe("championsleagueLeaguePageTitle", () => {
  it("優勝デッキが分かれば、区分名のすぐ後ろに置く", () => {
    expect(
      championsleagueLeaguePageTitle("チャンピオンズリーグ2027 千葉", "マスターリーグ", [
        "ドラパルトex(クラッシュハンマー型)",
      ]),
    ).toBe(
      "チャンピオンズリーグ2027 千葉 マスターリーグ 優勝はドラパルトex(クラッシュハンマー型)｜結果・入賞デッキ",
    );
  });

  it("1日目大会と2日目大会で優勝が 2 人いれば並べ、同じ呼び名はまとめ、呼べないものは省く", () => {
    expect(
      championsleagueLeaguePageTitle("チャンピオンズリーグ2026 横浜", "マスターリーグ", [
        "ドラパルトex",
        "サーナイトex",
      ]),
    ).toBe("チャンピオンズリーグ2026 横浜 マスターリーグ 優勝はドラパルトex / サーナイトex｜結果・入賞デッキ");
    expect(
      championsleagueLeaguePageTitle("チャンピオンズリーグ2026 横浜", "マスターリーグ", [
        "ドラパルトex",
        "",
        "ドラパルトex",
      ]),
    ).toBe("チャンピオンズリーグ2026 横浜 マスターリーグ 優勝はドラパルトex｜結果・入賞デッキ");
  });

  it("優勝デッキを呼べないときは、これまでの形にする", () => {
    const plain = "チャンピオンズリーグ2027 千葉 シニアリーグ 結果・優勝デッキ";

    expect(championsleagueLeaguePageTitle("チャンピオンズリーグ2027 千葉", "シニアリーグ", [])).toBe(plain);
    expect(championsleagueLeaguePageTitle("チャンピオンズリーグ2027 千葉", "シニアリーグ", [""])).toBe(plain);
  });
});

describe("championsleagueSocialTitle", () => {
  it("SNS のカードの題名は、優勝デッキ名を足さない以前の形", () => {
    expect(championsleagueSocialTitle(" チャンピオンズリーグ2027 千葉 ")).toBe(
      "チャンピオンズリーグ2027 千葉 結果・優勝デッキ",
    );
    expect(championsleagueSocialTitle("チャンピオンズリーグ2027 千葉", "マスターリーグ")).toBe(
      "チャンピオンズリーグ2027 千葉 マスターリーグ 結果・優勝デッキ",
    );
  });
});

import { describe, expect, it } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import {
  cityleagueUpcomingDateAnchor,
  cityleagueUpcomingListDescription,
  cityleagueUpcomingShortDate,
  groupCityleagueUpcomingByDate,
} from "@app/utils/cityleagueUpcomingList";

const event = (
  id: number,
  date: string,
  prefecture: [id: number, name: string],
  league = "オープン",
) =>
  ({
    id,
    date: `${date}T00:00:00+09:00`,
    started_at: `${date}T10:00:00+09:00`,
    shop_name: `店${id}`,
    prefecture_id: prefecture[0],
    prefecture_name: prefecture[1],
    league_title: league,
  }) as unknown as OfficialEventType;

const TOKYO: [number, string] = [13, "東京都"];
const HOKKAIDO: [number, string] = [1, "北海道"];

describe("groupCityleagueUpcomingByDate", () => {
  it("開催日の早い順にまとめ、同じ日は北から南・同じ県は ID 順に並べる", () => {
    const groups = groupCityleagueUpcomingByDate([
      event(30, "2027-01-10", TOKYO),
      event(20, "2027-01-09", TOKYO),
      event(21, "2027-01-09", HOKKAIDO, "シニア"),
      event(10, "2027-01-09", TOKYO),
    ]);

    expect(groups.map((group) => [group.dateParam, group.dateText])).toEqual([
      ["2027-01-09", "2027年1月9日(土)"],
      ["2027-01-10", "2027年1月10日(日)"],
    ]);
    expect(groups[0].rows).toEqual([
      { id: 21, shopName: "店21", detail: "北海道 / シニアリーグ / 10:00〜" },
      { id: 10, shopName: "店10", detail: "東京都 / オープンリーグ / 10:00〜" },
      { id: 20, shopName: "店20", detail: "東京都 / オープンリーグ / 10:00〜" },
    ]);
  });

  it("開始時刻が入っていない大会は、時刻を出さない", () => {
    const [group] = groupCityleagueUpcomingByDate([
      { ...event(1, "2027-01-09", TOKYO), started_at: "0001-01-01T00:00:00Z" } as never,
    ]);

    expect(group.rows[0].detail).toBe("東京都 / オープンリーグ");
  });

  it("1件も無ければ空", () => {
    expect(groupCityleagueUpcomingByDate([])).toEqual([]);
  });
});

describe("日付の索引", () => {
  it("飛ぶ先の id と、短い表示", () => {
    expect(cityleagueUpcomingDateAnchor("2027-01-09")).toBe("d-2027-01-09");
    expect(cityleagueUpcomingShortDate("2027-01-09", "2027年1月9日(土)")).toBe("1/9(土)");
    expect(cityleagueUpcomingShortDate("2027-01-09", "")).toBe("1/9");
  });
});

describe("cityleagueUpcomingListDescription", () => {
  it("期間と件数を入れる", () => {
    const groups = groupCityleagueUpcomingByDate([
      event(1, "2027-01-09", TOKYO),
      event(2, "2027-01-09", HOKKAIDO),
      event(3, "2027-03-14", TOKYO),
    ]);

    expect(cityleagueUpcomingListDescription(groups)).toBe(
      "これから開催されるシティリーグの日程と会場の一覧です。2027年1月9日(土)から2027年3月14日(日)までの3大会を、開催日ごとに掲載しています（5週間先まで）。各大会のページには、開催後に優勝からベスト16までの入賞デッキを掲載します。",
    );
  });

  it("開催日が 1 日だけなら「◯◯から◯◯まで」と書かない", () => {
    const groups = groupCityleagueUpcomingByDate([event(1, "2027-01-09", TOKYO)]);

    expect(cityleagueUpcomingListDescription(groups)).toContain("2027年1月9日(土)の1大会を");
  });

  it("予定が無いときは、無いと書く", () => {
    expect(cityleagueUpcomingListDescription([])).toContain("開催予定はありません");
  });
});

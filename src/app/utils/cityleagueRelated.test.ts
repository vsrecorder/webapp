import { describe, expect, it } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import {
  pickRelatedCityleagueEvents,
  RELATED_SAME_DATE_LIMIT,
  RELATED_SAME_PREFECTURE_LIMIT,
} from "@app/utils/cityleagueRelated";

// 上流は開催日を「JST 0:00 を UTC に直した値」で返す(2026-12-26 の大会は 12-25T15:00Z)
function event(id: number, day: number, prefecture: string): OfficialEventType {
  const date = new Date(Date.UTC(2026, 11, day) - 9 * 60 * 60 * 1000).toISOString();

  return {
    id,
    date,
    shop_name: `店舗${id}`,
    prefecture_name: prefecture,
    league_title: "オープン",
  } as unknown as OfficialEventType;
}

const ids = (events: OfficialEventType[]) => events.map((picked) => picked.id);

describe("pickRelatedCityleagueEvents", () => {
  it("同じ日の他会場を、自分の次の ID から輪の順に並べる(自分は入れない)", () => {
    const month = [event(1, 26, "東京都"), event(2, 26, "大阪府"), event(3, 26, "愛知県")];

    expect(ids(pickRelatedCityleagueEvents(month[0], month).sameDate)).toEqual([2, 3]);
    expect(ids(pickRelatedCityleagueEvents(month[1], month).sameDate)).toEqual([3, 1]);
    expect(ids(pickRelatedCityleagueEvents(month[2], month).sameDate)).toEqual([1, 2]);
  });

  it("別の日の大会は「同じ日」に入れない", () => {
    const month = [event(1, 26, "東京都"), event(2, 27, "大阪府")];

    expect(pickRelatedCityleagueEvents(month[0], month).sameDate).toEqual([]);
  });

  // 以前は全ページが同じ 20 件を指していて、残りは他の個別ページから 1 本もリンクされなかった
  it("同じ日の大会が上限より多くても、どの大会もちょうど上限の本数だけ他の大会から指される", () => {
    // 都道府県をすべて変えて、「同じ都道府県」の枠に入らないようにする
    const month = Array.from({ length: 30 }, (_, index) => event(100 + index, 26, `県${index}`));

    const inbound = new Map<number, number>();
    for (const self of month) {
      const { sameDate, samePrefecture } = pickRelatedCityleagueEvents(self, month);
      expect(sameDate).toHaveLength(RELATED_SAME_DATE_LIMIT);
      expect(samePrefecture).toEqual([]);
      for (const picked of sameDate) inbound.set(picked.id, (inbound.get(picked.id) ?? 0) + 1);
    }

    expect(month.map((self) => inbound.get(self.id))).toEqual(
      month.map(() => RELATED_SAME_DATE_LIMIT),
    );
  });

  it("同じ都道府県の大会を、開催日の近い順(次・前・次の次 …)に並べる", () => {
    const month = [
      event(1, 5, "東京都"),
      event(2, 12, "東京都"),
      event(3, 19, "東京都"),
      event(4, 26, "東京都"),
      event(5, 27, "東京都"),
      event(6, 19, "大阪府"),
    ];

    expect(ids(pickRelatedCityleagueEvents(month[2], month).samePrefecture)).toEqual([4, 2, 5, 1]);
    // 月の最初の大会には前が無いので、後ろから取り続ける
    expect(ids(pickRelatedCityleagueEvents(month[0], month).samePrefecture)).toEqual([2, 3, 4, 5]);
  });

  it("同じ都道府県の大会は上限までにする", () => {
    const month = Array.from({ length: 20 }, (_, index) => event(index + 1, index + 1, "東京都"));

    expect(pickRelatedCityleagueEvents(month[10], month).samePrefecture).toHaveLength(
      RELATED_SAME_PREFECTURE_LIMIT,
    );
  });

  it("同じ日・同じ都道府県の大会は「同じ都道府県」に出し、「同じ日」には重ねて出さない", () => {
    const month = [event(1, 26, "東京都"), event(2, 26, "東京都"), event(3, 26, "大阪府")];

    const related = pickRelatedCityleagueEvents(month[0], month);
    expect(ids(related.samePrefecture)).toEqual([2]);
    expect(ids(related.sameDate)).toEqual([3]);
  });

  it("一覧に自分が入っていなくても選べる", () => {
    const month = [event(2, 26, "大阪府"), event(3, 20, "東京都")];

    const related = pickRelatedCityleagueEvents(event(1, 26, "東京都"), month);
    expect(ids(related.sameDate)).toEqual([2]);
    expect(ids(related.samePrefecture)).toEqual([3]);
  });
});

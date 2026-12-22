import { describe, expect, it } from "vitest";

import {
  daysSinceSignup,
  formatNextEventDate,
  isNewUser,
  isNextBattleCandidate,
  isNextGymPromptDismissed,
  isNextGymPromptTiming,
  isShopKnownEvent,
  nextGymEventRange,
  pickNextEvent,
} from "@app/utils/nextGym";

// 上流は DATE を JST 0時(= UTC の前日 15時)で返す
function eventDate(ymd: string): string {
  return new Date(`${ymd}T00:00:00+09:00`).toISOString();
}

function event(id: number, ymd: string, startHHMM: string | null, title = "ポケモンカードジム　ジムバトル") {
  return {
    id,
    title,
    type_id: 4,
    date: eventDate(ymd) as unknown as Date,
    started_at: (startHHMM
      ? new Date(`${ymd}T${startHHMM}:00+09:00`).toISOString()
      : "0001-01-01T00:00:00Z") as unknown as Date,
  };
}

// 2026-12-22(火) 15:00 JST
const NOW = new Date("2026-12-22T15:00:00+09:00").getTime();
const TODAY = "2026-12-22";

describe("isNewUser", () => {
  it("記録が3件未満なら、登録からの日数によらず始めたばかり", () => {
    expect(isNewUser({ totalRecords: 2, daysSinceSignup: 200 })).toBe(true);
    expect(isNewUser({ totalRecords: 1, daysSinceSignup: undefined })).toBe(true);
  });

  it("記録が3件以上なら、登録から28日以内だけ始めたばかり", () => {
    expect(isNewUser({ totalRecords: 3, daysSinceSignup: 28 })).toBe(true);
    expect(isNewUser({ totalRecords: 3, daysSinceSignup: 29 })).toBe(false);
  });

  it("記録が3件以上で登録日が分からなければ出さない側に倒す", () => {
    expect(isNewUser({ totalRecords: 3, daysSinceSignup: undefined })).toBe(false);
  });
});

describe("daysSinceSignup", () => {
  it("経過日数を切り捨てで返す", () => {
    expect(daysSinceSignup("2026-12-01T15:00:00+09:00", NOW)).toBe(21);
    expect(daysSinceSignup("2026-12-21T16:00:00+09:00", NOW)).toBe(0);
  });

  it("読めない値は undefined", () => {
    expect(daysSinceSignup(undefined, NOW)).toBeUndefined();
    expect(daysSinceSignup("not a date", NOW)).toBeUndefined();
  });
});

describe("isNextGymPromptDismissed", () => {
  it("同じ記録を閉じたときだけ true(次の記録ではまた出る)", () => {
    expect(isNextGymPromptDismissed("rec1", "rec1")).toBe(true);
    expect(isNextGymPromptDismissed("rec1", "rec2")).toBe(false);
    expect(isNextGymPromptDismissed(undefined, "rec1")).toBe(false);
  });
});

describe("isShopKnownEvent", () => {
  it("店舗の付いたジム・シティリーグなどはお店が分かる", () => {
    expect(isShopKnownEvent({ shop_id: 10317, type_id: 4 })).toBe(true);
    expect(isShopKnownEvent({ shop_id: 10317, type_id: 2 })).toBe(true);
  });

  it("大型大会と店舗の無いイベントはお店が分からない", () => {
    expect(isShopKnownEvent({ shop_id: 10317, type_id: 1 })).toBe(false);
    expect(isShopKnownEvent({ shop_id: 0, type_id: 4 })).toBe(false);
    expect(isShopKnownEvent(null)).toBe(false);
  });
});

describe("nextGymEventRange", () => {
  it("今日から2週間(14日目まで)を JST の日付で返す", () => {
    expect(nextGymEventRange(NOW)).toEqual({ startDate: "2026-12-22", endDate: "2027-01-04" });
  });

  it("JST の0時を過ぎていれば、UTC ではまだ前日でも今日から数える", () => {
    const justAfterMidnight = new Date("2026-12-23T00:30:00+09:00").getTime();
    expect(nextGymEventRange(justAfterMidnight).startDate).toBe("2026-12-23");
  });
});

describe("isNextBattleCandidate", () => {
  it("ジムバトル・トレーナーズリーグ・シティリーグは挙げる", () => {
    expect(isNextBattleCandidate({ title: "ポケモンカードジム　ジムバトル", type_id: 4 })).toBe(true);
    expect(isNextBattleCandidate({ title: "シティリーグ2027 シーズン3", type_id: 2 })).toBe(true);
  });

  it("年齢で区切った回(ジュニア・シニア・小学生以下)は挙げない", () => {
    expect(
      isNextBattleCandidate({
        title: "ポケモンセンター　ポケカでカジュアルバトル！（ジュニアリーグ）",
        type_id: 4,
      }),
    ).toBe(false);
    expect(
      isNextBattleCandidate({ title: "ポケモンカードジム　ジムバトル／小学生以下（スタンダード）", type_id: 4 }),
    ).toBe(false);
    expect(
      isNextBattleCandidate({
        title: "ポケモンカードジム　トレーナーズリーグ",
        type_id: 3,
        league_title: "シニアリーグ",
      }),
    ).toBe(false);
    expect(
      isNextBattleCandidate({
        title: "ポケモンカードジム　トレーナーズリーグ（オープンリーグ）",
        type_id: 3,
        league_title: "オープンリーグ",
      }),
    ).toBe(true);
  });

  it("教室とジャッジの募集は挙げない", () => {
    expect(
      isNextBattleCandidate({ title: "ポケモンカードゲーム教室（当日先着枠）", type_id: 4 }),
    ).toBe(false);
    expect(isNextBattleCandidate({ title: "チャンピオンズリーグ2027千葉　ジャッジ稼働", type_id: 1 })).toBe(
      false,
    );
  });
});

describe("pickNextEvent", () => {
  const events = [
    event(1, "2026-12-20", "14:00"), // 過去
    event(2, "2026-12-22", "13:00"), // 今日・もう始まった
    event(3, "2026-12-22", "18:00"), // 今日・これから
    event(4, "2026-12-26", "14:00"),
  ];

  it("案A(記録した直後)は、今日もう始まった予定を「次」に挙げない", () => {
    expect(
      pickNextEvent(events, { today: TODAY, now: NOW, includeStartedToday: false })?.id,
    ).toBe(3);
  });

  it("案B(ホーム)は、今日の予定なら始まっていても挙げる", () => {
    expect(
      pickNextEvent(events, { today: TODAY, now: NOW, includeStartedToday: true })?.id,
    ).toBe(2);
  });

  it("除くイベント(記録したもの)は飛ばす", () => {
    expect(
      pickNextEvent(events, {
        excludeIds: [2, 3],
        today: TODAY,
        now: NOW,
        includeStartedToday: true,
      })?.id,
    ).toBe(4);
  });

  it("今日の予定で開始時刻が無いものは、案Aでは挙げない", () => {
    const noStart = [event(5, "2026-12-22", null), event(6, "2026-12-27", "10:00")];
    expect(
      pickNextEvent(noStart, { today: TODAY, now: NOW, includeStartedToday: false })?.id,
    ).toBe(6);
  });

  it("教室は対戦ではないので「次」に挙げない", () => {
    const withClass = [
      event(7, "2026-12-26", "10:30", "ポケモンカードゲーム教室（当日先着枠）"),
      event(8, "2026-12-26", "14:30", "ポケモンセンター　ポケカでカジュアルバトル！"),
    ];
    expect(
      pickNextEvent(withClass, { today: TODAY, now: NOW, includeStartedToday: true })?.id,
    ).toBe(8);
  });

  it("候補が無ければ null", () => {
    expect(
      pickNextEvent([event(1, "2026-12-20", "14:00")], {
        today: TODAY,
        now: NOW,
        includeStartedToday: true,
      }),
    ).toBeNull();
  });
});

describe("isNextGymPromptTiming", () => {
  const base = {
    today: TODAY,
    matchCount: 3,
    lastMatchAt: new Date("2026-12-22T14:00:00+09:00").toISOString(),
    finished: false,
    now: NOW,
  };

  it("後日まとめて入力した記録は、対戦が1つ入った時点で出す", () => {
    expect(isNextGymPromptTiming({ ...base, eventDate: eventDate("2026-12-20") })).toBe(true);
  });

  it("対戦が0件なら出さない", () => {
    expect(
      isNextGymPromptTiming({ ...base, eventDate: eventDate("2026-12-20"), matchCount: 0 }),
    ).toBe(false);
  });

  it("当日の記録は、大会の合間(最後の対戦から6時間以内)には出さない", () => {
    expect(isNextGymPromptTiming({ ...base, eventDate: eventDate(TODAY) })).toBe(false);
  });

  it("当日の記録でも「記録を終える」を押したら出す", () => {
    expect(isNextGymPromptTiming({ ...base, eventDate: eventDate(TODAY), finished: true })).toBe(
      true,
    );
  });

  it("当日の記録で、最後の対戦から6時間を過ぎたら出す", () => {
    expect(
      isNextGymPromptTiming({
        ...base,
        eventDate: eventDate(TODAY),
        lastMatchAt: new Date("2026-12-22T08:59:00+09:00").toISOString(),
      }),
    ).toBe(true);
  });

  it("未来日の記録(予定を先に作った)には出さない", () => {
    expect(
      isNextGymPromptTiming({ ...base, eventDate: eventDate("2026-12-26"), finished: true }),
    ).toBe(false);
  });

  it("イベント日が未設定なら出さない", () => {
    expect(isNextGymPromptTiming({ ...base, eventDate: "0001-01-01T00:00:00Z" })).toBe(false);
    expect(isNextGymPromptTiming({ ...base, eventDate: null })).toBe(false);
  });
});

describe("formatNextEventDate", () => {
  it("「12/26(土)」の形にする", () => {
    expect(formatNextEventDate(eventDate("2026-12-26"))).toBe("12/26(土)");
  });

  it("読めない値は空文字", () => {
    expect(formatNextEventDate("not a date")).toBe("");
  });
});

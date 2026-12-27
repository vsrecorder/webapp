import { describe, expect, it } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import {
  CITYLEAGUE_PENDING_DAYS,
  cityleagueUpcomingDescription,
  cityleagueUpcomingFacts,
  cityleagueUpcomingRecordCreatePath,
  cityleagueUpcomingStatus,
  cityleagueUpcomingSummary,
  cityleagueUpcomingTitle,
  isWithinCityleaguePendingWindow,
  toCityleagueUpcoming,
} from "@app/utils/cityleagueUpcoming";

// 本番の応答の形(2026-12-28 の公式イベントの一覧から)
const event = (overrides: Partial<OfficialEventType> = {}) =>
  ({
    id: 1170537,
    title: "シティリーグ2027 シーズン2",
    address: "東京都千代田区外神田1-2-3",
    venue: "",
    date: "2027-01-09T00:00:00+09:00",
    started_at: "2027-01-09T10:00:00+09:00",
    ended_at: "2027-01-09T00:00:00+09:00",
    type_id: 2,
    type_name: "シティリーグ",
    league_id: 1389,
    league_title: "オープン",
    regulation_title: "スタンダード",
    csp_flg: true,
    capacity: 64,
    shop_id: 18893,
    shop_name: "テストの店 秋葉原店",
    prefecture_id: 13,
    prefecture_name: "東京都",
    environment_id: "m7",
    environment_title: "ハドウシーカー",
    standard_regulation_id: "HIJ",
    standard_regulation_marks: "H・I・J",
    ...overrides,
  }) as unknown as OfficialEventType;

describe("isWithinCityleaguePendingWindow", () => {
  it("開催前と、開催日から決めた日数のあいだは出す。それを過ぎたら出さない", () => {
    expect(isWithinCityleaguePendingWindow("2027-03-14", "2026-12-28")).toBe(true);
    expect(isWithinCityleaguePendingWindow("2026-12-28", "2026-12-28")).toBe(true);
    expect(isWithinCityleaguePendingWindow("2026-12-21", "2026-12-28")).toBe(true);
    expect(isWithinCityleaguePendingWindow("2026-12-20", "2026-12-28")).toBe(false);
    expect(CITYLEAGUE_PENDING_DAYS).toBe(7);
  });
});

describe("cityleagueUpcomingStatus", () => {
  it("開催日と今日の前後で決まる", () => {
    expect(cityleagueUpcomingStatus("2027-01-09", "2027-01-08")).toBe("scheduled");
    expect(cityleagueUpcomingStatus("2027-01-09", "2027-01-09")).toBe("today");
    expect(cityleagueUpcomingStatus("2027-01-09", "2027-01-10")).toBe("held");
  });
});

describe("toCityleagueUpcoming", () => {
  it("開催前のシティリーグは、開催情報にする", () => {
    expect(toCityleagueUpcoming(event(), "2026-12-28")).toEqual({
      id: 1170537,
      status: "scheduled",
      title: "シティリーグ2027 シーズン2",
      shop_name: "テストの店 秋葉原店",
      address: "東京都千代田区外神田1-2-3",
      prefecture_name: "東京都",
      league_title: "オープン",
      environment_title: "ハドウシーカー",
      regulation_title: "スタンダード",
      standard_regulation_marks: "H・I・J",
      capacity: 64,
      dateParam: "2027-01-09",
      dateText: "2027年1月9日(土)",
      startTime: "10:00",
    });
  });

  it("シティリーグでない公式イベント(ジムバトルなど)は出さない", () => {
    expect(toCityleagueUpcoming(event({ type_id: 1 }), "2026-12-28")).toBeUndefined();
  });

  it("開催日から日が経っても結果が載らなかった大会は出さない(今までどおり 404)", () => {
    expect(toCityleagueUpcoming(event(), "2027-01-16")?.status).toBe("held");
    expect(toCityleagueUpcoming(event(), "2027-01-17")).toBeUndefined();
  });

  it("開催日が読めない大会は出さない", () => {
    expect(
      toCityleagueUpcoming(event({ date: "こわれた値" as unknown as Date }), "2026-12-28"),
    ).toBeUndefined();
  });

  it("結果は届いたがまだ出していない大会は、開催日が今日でも「結果待ち」", () => {
    expect(toCityleagueUpcoming(event(), "2027-01-09")?.status).toBe("today");
    expect(toCityleagueUpcoming(event(), "2027-01-09", { resultsHidden: true })?.status).toBe(
      "held",
    );
  });

  it("定員が入っていない(0 や負の値)ときは 0 にする", () => {
    expect(toCityleagueUpcoming(event({ capacity: -1 }), "2026-12-28")?.capacity).toBe(0);
  });
});

describe("題名・説明", () => {
  const upcoming = toCityleagueUpcoming(event(), "2026-12-28")!;
  const today = toCityleagueUpcoming(event(), "2027-01-09")!;
  const held = toCityleagueUpcoming(event(), "2027-01-10")!;

  it("題名は大会名・月日・店舗名(都道府県)の順で、結果があるようには書かない", () => {
    expect(cityleagueUpcomingTitle(upcoming)).toBe(
      "シティリーグ2027 シーズン2 1/9 テストの店 秋葉原店(東京都) 開催情報",
    );
    expect(cityleagueUpcomingTitle(held)).toBe(
      "シティリーグ2027 シーズン2 1/9 テストの店 秋葉原店(東京都) 結果は準備中",
    );
    expect(cityleagueUpcomingTitle(upcoming)).not.toContain("優勝");
  });

  it("一文は、開催前・当日・開催後で時制を変える", () => {
    expect(cityleagueUpcomingSummary(upcoming)).toBe(
      "2027年1月9日(土)に東京都のテストの店 秋葉原店で開催されるシティリーグ2027 シーズン2（オープンリーグ / 環境『ハドウシーカー』）の開催情報です。結果（優勝からベスト16までの入賞デッキ）は、開催後にこのページに掲載します。",
    );
    expect(cityleagueUpcomingSummary(today)).toContain("本日（2027年1月9日(土)）、");
    expect(cityleagueUpcomingSummary(held)).toContain("で開催されたシティリーグ2027 シーズン2");
    expect(cityleagueUpcomingSummary(held)).toContain("公式の発表が出しだい");
  });

  it("対戦環境がまだ決まっていない先の大会では、環境の部分を書かない", () => {
    const undecided = toCityleagueUpcoming(
      event({ environment_id: "", environment_title: "" }),
      "2026-12-28",
    )!;

    expect(cityleagueUpcomingSummary(undecided)).toContain(
      "シティリーグ2027 シーズン2（オープンリーグ）の開催情報です。",
    );
    expect(cityleagueUpcomingSummary(undecided)).not.toContain("『");
  });

  it("説明には、分かっている開始時刻・定員・住所を足す", () => {
    expect(cityleagueUpcomingDescription(upcoming)).toMatch(
      /掲載します。開始 10:00、定員 64名、会場は東京都千代田区外神田1-2-3。$/,
    );

    const bare = toCityleagueUpcoming(
      event({ capacity: 0, address: "", started_at: "0001-01-01T00:00:00Z" as unknown as Date }),
      "2026-12-28",
    )!;
    expect(cityleagueUpcomingDescription(bare)).toBe(cityleagueUpcomingSummary(bare));
  });
});

describe("cityleagueUpcomingFacts", () => {
  // 公式の「会場」の欄は、住所の書き直しや連絡事項が入っているので出さない
  it("開催情報の行を並べる。会場は店舗名だけ", () => {
    const upcoming = toCityleagueUpcoming(
      event({ venue: "時間に間に合うように来るように" }),
      "2026-12-28",
    )!;

    expect(cityleagueUpcomingFacts(upcoming)).toEqual([
      { label: "開催日", value: "2027年1月9日(土)" },
      { label: "開始", value: "10:00" },
      { label: "会場", value: "テストの店 秋葉原店" },
      { label: "住所", value: "東京都千代田区外神田1-2-3" },
      { label: "リーグ", value: "オープンリーグ" },
      { label: "定員", value: "64名" },
      { label: "レギュレーション", value: "スタンダード（H・I・J）" },
      { label: "対戦環境", value: "『ハドウシーカー』" },
    ]);
  });

  it("値の無い行は出さない", () => {
    const upcoming = toCityleagueUpcoming(
      event({ capacity: 0, address: "", regulation_title: "", standard_regulation_marks: "" }),
      "2026-12-28",
    )!;

    expect(cityleagueUpcomingFacts(upcoming).map((fact) => fact.label)).toEqual([
      "開催日",
      "開始",
      "会場",
      "リーグ",
      "対戦環境",
    ]);
  });

  it("対戦環境がまだ決まっていない大会では、対戦環境の行を出さない", () => {
    const upcoming = toCityleagueUpcoming(
      event({ environment_id: "", environment_title: "" }),
      "2026-12-28",
    )!;

    expect(cityleagueUpcomingFacts(upcoming).map((fact) => fact.label)).not.toContain("対戦環境");
  });
});

describe("cityleagueUpcomingRecordCreatePath", () => {
  it("この大会と開催日を指定して、記録の作成を開く", () => {
    expect(cityleagueUpcomingRecordCreatePath({ id: 1170537, dateParam: "2027-01-09" })).toBe(
      "/records/create?official_event_id=1170537&event_date=2027-01-09",
    );
  });
});

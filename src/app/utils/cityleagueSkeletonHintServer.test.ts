import { beforeEach, describe, expect, it, vi } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import {
  CityleagueTerm,
  getAllCityleagueEventRefs,
  getCityleagueSeasons,
  getEnvironments,
} from "@app/utils/cityleague";
import {
  cityleagueDateLabel,
  getCityleagueDateHint,
  getCityleagueDateHints,
  getCityleagueMonthHint,
  getCityleagueSeasonHint,
  hintForDirectOpen,
} from "@app/utils/cityleagueSkeletonHintServer";

const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));

vi.mock("@app/utils/cityleague", async (original) => ({
  ...(await original<typeof import("@app/utils/cityleague")>()),
  getAllCityleagueEventRefs: vi.fn(),
  getCityleagueSeasons: vi.fn(),
  getEnvironments: vi.fn(),
}));

const ref = (id: number, day: string, shopName: string) => ({
  id,
  date: `${day}T00:00:00+09:00`,
  leagueType: 1,
  shopName,
  prefecture: "東京都",
});

const event = (id: number, day: string) =>
  ({
    id,
    date: `${day}T00:00:00+09:00`,
    title: "シティリーグ2027 シーズン2",
    environment_title: "ハドウシーカー",
  }) as unknown as OfficialEventType;

// 波かっこを外すとモックが戻り値になり、vitest が後片付けの関数として呼んでしまう
beforeEach(() => {
  vi.mocked(getAllCityleagueEventRefs).mockReset();
});

describe("getCityleagueDateHints", () => {
  // 件数で切った一覧の末尾の日は途中までしか載っていない。先頭の会場も一覧の並びでは決まらない
  it("一覧に載っている日だけを、一覧に載っていない大会も含めて数える", async () => {
    vi.mocked(getAllCityleagueEventRefs).mockResolvedValue([
      ref(2, "2026-12-20", "先頭の店"),
      ref(1, "2026-12-20", "次の店"),
      ref(3, "2026-12-19", "別の日の店"),
    ]);

    const hints = await getCityleagueDateHints([event(1, "2026-12-20")]);

    expect(hints).toEqual({
      labels: [{ title: "シティリーグ2027 シーズン2", environment: "ハドウシーカー" }],
      days: { "2026-12-20": [[2, 0, 0], 0, [["先頭の店", "東京都"], ["次の店", "東京都"]]] },
    });
  });

  it("取れなくても、一覧は出せるように空を返す", async () => {
    vi.mocked(getAllCityleagueEventRefs).mockRejectedValue(new Error("down"));

    expect(await getCityleagueDateHints([event(1, "2026-12-20")])).toEqual({ labels: [], days: {} });
  });
});

describe("cityleagueDateLabel", () => {
  const term = (id: string, title: string, from: string, to: string) =>
    ({ id, title, from_date: from, to_date: to }) as unknown as CityleagueTerm;
  const seasons = [
    term("2027s2", "シティリーグ2027 シーズン2", "2026-12-05", "2027-01-17"),
    term("2023s1", "シティリーグ2023 シーズン1", "2022-10-08", "2022-11-27"),
  ];

  it("開催日が入るシーズンの名前を大会名にする。リーグ名の付くシーズンだけ足す", () => {
    expect(cityleagueDateLabel(seasons, [], "2026-12-20").title).toBe("シティリーグ2027 シーズン2");
    expect(cityleagueDateLabel(seasons, [], "2022-10-12").title).toBe(
      "シティリーグ2023 シーズン1 オープンリーグ",
    );
    expect(cityleagueDateLabel(seasons, [], "2026-12-01").title).toBeUndefined();
  });
});

describe("URL から直接開いたときの手がかり", () => {
  const term = (id: string, title: string, from: string, to: string) =>
    ({ id, title, from_date: from, to_date: to }) as unknown as CityleagueTerm;

  beforeEach(() => {
    vi.mocked(getAllCityleagueEventRefs).mockResolvedValue([
      ref(2, "2026-12-20", "先頭の店"),
      ref(1, "2026-12-20", "次の店"),
      ref(3, "2026-11-30", "別の月の店"),
    ]);
    vi.mocked(getCityleagueSeasons).mockResolvedValue([
      term("2027s2", "シティリーグ2027 シーズン2", "2026-12-05", "2027-01-17"),
    ]);
    vi.mocked(getEnvironments).mockResolvedValue([
      term("m7", "ハドウシーカー", "2026-11-27", "2027-01-21"),
    ]);
  });

  it("開催日は、その日の件数と先頭の会場を返す", async () => {
    const shared = {
      title: "シティリーグ2027 シーズン2",
      environment: "ハドウシーカー",
      prefecture: "東京都",
    };

    expect(await getCityleagueDateHint("2026-12-20")).toEqual({
      counts: [{ leagueTitle: "オープン", count: 2 }],
      leads: [
        { ...shared, shopName: "先頭の店" },
        { ...shared, shopName: "次の店" },
      ],
    });
  });

  it("開催月・シーズンは、その期間の件数と日ごとの大会数を返す", async () => {
    expect(await getCityleagueMonthHint("2026-12")).toEqual({
      count: 2,
      days: [["2026-12-20", 2]],
    });
    expect(await getCityleagueSeasonHint("2027s2")).toEqual({
      title: "シティリーグ2027 シーズン2",
      subtitle: "2026年12月5日 〜 2027年1月17日",
      count: 2,
      days: [["2026-12-20", 2]],
    });
  });

  it("404 になる URL では何も返さない", async () => {
    expect(await getCityleagueDateHint("2026-12-99")).toBeUndefined();
    expect(await getCityleagueDateHint("2026-12-21")).toBeUndefined();
    expect(await getCityleagueMonthHint("2026-13")).toBeUndefined();
    expect(await getCityleagueSeasonHint("none")).toBeUndefined();
  });

  it("画面の中の移動や先読みでは取りに行かない", async () => {
    const getHint = vi.fn(async () => "手がかり");

    request.headers = new Headers({ "sec-fetch-dest": "empty" });
    expect(await hintForDirectOpen(getHint)).toBeUndefined();
    expect(getHint).not.toHaveBeenCalled();

    request.headers = new Headers({ "sec-fetch-dest": "document" });
    expect(await hintForDirectOpen(getHint)).toBe("手がかり");
  });

  // iOS Safari 16.4 より前などは Sec-Fetch-Dest を送らない
  it("Sec-Fetch-Dest を送らないブラウザは、Accept で見分ける", async () => {
    const getHint = vi.fn(async () => "手がかり");

    request.headers = new Headers({ accept: "*/*" });
    expect(await hintForDirectOpen(getHint)).toBeUndefined();
    expect(getHint).not.toHaveBeenCalled();

    request.headers = new Headers({ accept: "text/html,application/xhtml+xml" });
    expect(await hintForDirectOpen(getHint)).toBe("手がかり");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import { CityleagueTerm, getAllCityleagueEventRefs } from "@app/utils/cityleague";
import { cityleagueDateLabel, getCityleagueDateHints } from "@app/utils/cityleagueSkeletonHintServer";

vi.mock("@app/utils/cityleague", async (original) => ({
  ...(await original<typeof import("@app/utils/cityleague")>()),
  getAllCityleagueEventRefs: vi.fn(),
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

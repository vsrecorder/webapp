import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchOpponentMatchup,
  findOpponentMatchup,
  recordJSTDate,
} from "@app/utils/deckMatchup";
import { OpponentDeckUsageItemType } from "@app/types/opponent_deck_usage_stat";
import { todayJSTDateString } from "@app/utils/date";

// 集計行を最小限の項目で作る(スプライトは並び順に position を振る)
function row(
  deckInfo: string,
  spriteIds: string[],
  counts: { count: number; wins: number; losses: number },
): OpponentDeckUsageItemType {
  return {
    deck_info: deckInfo,
    usage_rate: 0,
    win_rate: 0,
    pokemon_sprites: spriteIds.map((id, i) => ({ id, position: i + 1 })),
    ...counts,
  };
}

const sprites = (...ids: string[]) => ids.map((id, i) => ({ id, position: i + 1 }));

describe("findOpponentMatchup", () => {
  it("名前の表記ゆれ・1体目と2体目の入れ替えで割れた行を合算する", () => {
    const stat = {
      decks: [
        row("リザードンex", ["0006", "0018"], { count: 3, wins: 2, losses: 1 }),
        row("リザードン", ["0018", "0006"], { count: 2, wins: 0, losses: 2 }),
        row("サーナイトex", ["0282"], { count: 4, wins: 4, losses: 0 }),
      ],
    };

    expect(findOpponentMatchup(stat, sprites("0006", "0018"))).toEqual({
      count: 5,
      wins: 2,
      losses: 3,
      draws: 0,
      winRate: 0.4,
      winStreak: null,
    });
  });

  it("引き分けは対戦数に入れ、勝率の分母からは外す", () => {
    const stat = { decks: [row("ドラパルトex", ["0887"], { count: 4, wins: 1, losses: 1 })] };

    expect(findOpponentMatchup(stat, sprites("0887"))).toEqual({
      count: 4,
      wins: 1,
      losses: 1,
      draws: 2,
      winRate: 0.5,
      winStreak: null,
    });
  });

  it("引き分けだけなら勝率は出さない(null)", () => {
    const stat = { decks: [row("ドラパルトex", ["0887"], { count: 1, wins: 0, losses: 0 })] };

    expect(findOpponentMatchup(stat, sprites("0887"))?.winRate).toBeNull();
  });

  it("スプライト未設定、または集計に無い相手なら null", () => {
    const stat = { decks: [row("リザードンex", ["0006"], { count: 1, wins: 1, losses: 0 })] };

    expect(findOpponentMatchup(stat, [])).toBeNull();
    expect(findOpponentMatchup(stat, sprites("0282"))).toBeNull();
  });
});

describe("findOpponentMatchup の連勝", () => {
  const withResults = (
    deckInfo: string,
    spriteIds: string[],
    results: [number, "win" | "loss" | "draw"][],
  ): OpponentDeckUsageItemType => ({
    ...row(deckInfo, spriteIds, {
      count: results.length,
      wins: results.filter(([, r]) => r === "win").length,
      losses: results.filter(([, r]) => r === "loss").length,
    }),
    match_results: results.map(([seq, result]) => ({ seq, result })),
  });

  it("表記ゆれで割れた行も通し番号で並べ直し、新しい方から続く勝ちを数える", () => {
    const stat = {
      decks: [
        // 古い順: 0負 1勝 2勝(別表記) 3勝 4勝(別表記)
        withResults("リザードンex", ["0006", "0018"], [[0, "loss"], [1, "win"], [3, "win"]]),
        withResults("リザードン", ["0018", "0006"], [[2, "win"], [4, "win"]]),
        withResults("サーナイトex", ["0282"], [[5, "loss"]]),
      ],
    };

    expect(findOpponentMatchup(stat, sprites("0006", "0018"))?.winStreak).toBe(4);
  });

  it("いちばん新しい対戦が負け・引き分けなら 0", () => {
    const lost = { decks: [withResults("リザードンex", ["0006"], [[0, "win"], [1, "loss"]])] };
    const drew = { decks: [withResults("リザードンex", ["0006"], [[0, "win"], [1, "draw"]])] };

    expect(findOpponentMatchup(lost, sprites("0006"))?.winStreak).toBe(0);
    expect(findOpponentMatchup(drew, sprites("0006"))?.winStreak).toBe(0);
  });

  it("勝敗の並びが無い行が混ざれば(古い上流)、数えられないので null", () => {
    const stat = {
      decks: [
        withResults("リザードンex", ["0006"], [[0, "win"]]),
        row("リザードン", ["0006"], { count: 1, wins: 1, losses: 0 }),
      ],
    };

    expect(findOpponentMatchup(stat, sprites("0006"))?.winStreak).toBeNull();
  });
});

describe("recordJSTDate", () => {
  it("開催日を JST の暦日にする(上流は JST 0:00 を UTC で返す)", () => {
    expect(recordJSTDate("2026-12-08T15:00:00Z")).toBe("2026-12-09");
  });

  it("開催日が未設定(ゼロ値)なら作成日で見る", () => {
    expect(recordJSTDate("0001-01-01T00:00:00Z", "2026-12-09T01:00:00Z")).toBe("2026-12-09");
    expect(recordJSTDate(undefined, undefined)).toBeNull();
  });
});

describe("fetchOpponentMatchup", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

  // 環境は日付ごとに返す。集計は1行だけ持つ
  function stubFetch(envByDate: Record<string, { id: string; title: string } | null>) {
    const fetchMock = vi.fn(async (url: string) => {
      const u = new URL(url, "https://example.test");
      if (u.pathname === "/api/environments") {
        const env = envByDate[u.searchParams.get("date") ?? ""];
        return env ? json(env) : new Response("not found", { status: 404 });
      }
      if (u.pathname.endsWith("/opponent-deck-usage")) {
        return json({
          decks: [
            {
              ...row("リザードンex", ["0006", "0018"], { count: 3, wins: 2, losses: 1 }),
              match_results: [
                { seq: 0, result: "loss" },
                { seq: 1, result: "win" },
                { seq: 2, result: "win" },
              ],
            },
          ],
        });
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  const today = todayJSTDateString();
  const todayISO = `${today}T00:00:00Z`;
  const base = {
    userId: "u1",
    deckId: "deck-1",
    regulationId: 1,
    eventDate: todayISO,
    sprites: sprites("0006", "0018"),
  };

  it("現在の環境・使用デッキ・レギュレーションで絞って取り、環境名を添えて返す", async () => {
    const fetchMock = stubFetch({ [today]: { id: "env-now", title: "現環境" } });

    const got = await fetchOpponentMatchup(base);

    expect(got).toEqual({
      count: 3,
      wins: 2,
      losses: 1,
      draws: 0,
      winRate: 2 / 3,
      winStreak: 2,
      environmentTitle: "現環境",
    });
    const usageUrl = new URL(
      String(fetchMock.mock.calls.find((c) => String(c[0]).includes("opponent-deck-usage"))?.[0]),
      "https://example.test",
    );
    expect(usageUrl.pathname).toBe("/api/users/u1/opponent-deck-usage");
    expect(usageUrl.searchParams.get("deck_id")).toBe("deck-1");
    expect(usageUrl.searchParams.get("environment_id")).toBe("env-now");
    expect(usageUrl.searchParams.get("regulation_id")).toBe("1");
    expect(usageUrl.searchParams.get("with_match_results")).toBe("true");
  });

  it("記録の開催日が現在の環境に入っていなければ(遡り記録)、集計を取らずに null", async () => {
    const fetchMock = stubFetch({
      [today]: { id: "env-now", title: "現環境" },
      "2020-01-01": { id: "env-old", title: "旧環境" },
    });

    expect(await fetchOpponentMatchup({ ...base, eventDate: "2020-01-01T00:00:00Z" })).toBeNull();
    expect(fetchMock.mock.calls.some((c) => String(c[0]).includes("opponent-deck-usage"))).toBe(
      false,
    );
  });

  it("開催日が過去でも、同じ環境の中なら出す", async () => {
    stubFetch({
      [today]: { id: "env-now", title: "現環境" },
      "2020-01-01": { id: "env-now", title: "現環境" },
    });

    expect(await fetchOpponentMatchup({ ...base, eventDate: "2020-01-01T00:00:00Z" })).not.toBeNull();
  });

  it("使用デッキ未設定・相手のスプライト無しなら、取得せずに null", async () => {
    const fetchMock = stubFetch({ [today]: { id: "env-now", title: "現環境" } });

    expect(await fetchOpponentMatchup({ ...base, deckId: "" })).toBeNull();
    expect(await fetchOpponentMatchup({ ...base, sprites: [] })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("現在の環境が引けなければ null", async () => {
    stubFetch({});

    expect(await fetchOpponentMatchup(base)).toBeNull();
  });

  it("集計にこの相手が見当たらなければ null", async () => {
    stubFetch({ [today]: { id: "env-now", title: "現環境" } });

    expect(await fetchOpponentMatchup({ ...base, sprites: sprites("0282") })).toBeNull();
  });
});

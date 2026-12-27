import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";
import { generateWeekOptions, lastWeekValue } from "@app/utils/week";
import {
  getInitialWeeklyDeckUsage,
  INITIAL_WEEKLY_DECK_USAGE_WAIT_MS,
  initialWeeklyDeckUsageQuery,
  isRecentWeek,
  nameWeeklyDeckUsageSprites,
} from "@app/utils/weeklyDeckUsageUpstream";

// スプライトのポケモン名の取得は差し替える(別の fetch。集計の取得だけを数えるため)
const spriteNamesMock = vi.hoisted(() => vi.fn(async (): Promise<Record<string, string>> => ({})));

vi.mock("@app/utils/pokemonSpriteNamesServer", () => ({
  getPokemonSpriteNames: spriteNamesMock,
}));

const stat: WeeklyDeckUsageStatType = {
  week: "2026-12-14",
  week_start: "2026-12-14",
  week_end: "2026-12-20",
  grouping: "first_sprite",
  total_votes: 100,
  contributor_count: 10,
  decks: [
    {
      fingerprint: "0887",
      count: 60,
      usage_rate: 0.6,
      wins: 30,
      losses: 30,
      win_rate: 0.5,
      pokemon_sprites: [{ id: "0887", position: 1 }],
      members: [
        {
          fingerprint: "0257,0887",
          count: 60,
          usage_rate: 0.6,
          wins: 30,
          losses: 30,
          win_rate: 0.5,
          pokemon_sprites: [
            { id: "0887", position: 1 },
            { id: "0257", position: 2 },
          ],
        },
      ],
    },
    {
      fingerprint: "",
      count: 40,
      usage_rate: 0.4,
      wins: 20,
      losses: 20,
      win_rate: 0.5,
      pokemon_sprites: [],
    },
  ],
};

describe("isRecentWeek", () => {
  // 今週 = 2026-09-21
  it("今週・先週は数字がまだ動く週として扱う", () => {
    expect(isRecentWeek("2026-09-21", "2026-09-21")).toBe(true);
    expect(isRecentWeek("2026-09-14", "2026-09-21")).toBe(true);
  });

  it("それより前の週は集計が確定した週として扱う", () => {
    expect(isRecentWeek("2026-09-07", "2026-09-21")).toBe(false);
  });
});

describe("nameWeeklyDeckUsageSprites", () => {
  it("行と内訳のスプライトにポケモン名を書き込み、分からないものはそのままにする", () => {
    const named = nameWeeklyDeckUsageSprites(stat, { "887": "ドラパルト" });

    expect(named.decks[0].pokemon_sprites).toEqual([{ id: "0887", position: 1, name: "ドラパルト" }]);
    expect(named.decks[0].members?.[0].pokemon_sprites).toEqual([
      { id: "0887", position: 1, name: "ドラパルト" },
      { id: "0257", position: 2 },
    ]);
    // 「その他」はスプライトを持たない。内訳の無い行に members を足さない
    expect(named.decks[1].pokemon_sprites).toEqual([]);
    expect(named.decks[1]).not.toHaveProperty("members");
    // 元の集計は書き換えない
    expect(stat.decks[0].pokemon_sprites[0]).toEqual({ id: "0887", position: 1 });
  });
});

describe("initialWeeklyDeckUsageQuery", () => {
  it("何も指定が無ければ、先週を「1体目でまとめる」で出す", () => {
    expect(initialWeeklyDeckUsageQuery(null, null)).toEqual({
      week: lastWeekValue(),
      grouping: "first_sprite",
    });
  });

  it("選べる週(直近12週)と集計単位は、URL の値を使う", () => {
    const oldest = generateWeekOptions(12)[11].value;

    expect(initialWeeklyDeckUsageQuery(oldest, "exact")).toEqual({ week: oldest, grouping: "exact" });
  });

  it("選べない週・知らない集計単位は既定へ寄せる", () => {
    expect(initialWeeklyDeckUsageQuery("1999-01-04", "zzz")).toEqual({
      week: lastWeekValue(),
      grouping: "first_sprite",
    });
  });
});

describe("getInitialWeeklyDeckUsage", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.VSRECORDER_UPSTREAM_ORIGIN = "http://core.test";
    spriteNamesMock.mockResolvedValue({ "887": "ドラパルト" });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
    delete process.env.VSRECORDER_UPSTREAM_ORIGIN;
  });

  it("集計を Data Cache を通して取り、ポケモン名を書き込んで、週・集計単位と一緒に返す", async () => {
    fetchMock.mockResolvedValue(Response.json(stat));

    const initial = await getInitialWeeklyDeckUsage("2026-12-14", "first_sprite");

    expect(initial?.week).toBe("2026-12-14");
    expect(initial?.grouping).toBe("first_sprite");
    expect(initial?.stat.decks[0].pokemon_sprites[0].name).toBe("ドラパルト");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "http://core.test/api/v1beta/deck_meta/weekly_usage?week=2026-12-14&grouping=first_sprite",
    );
    // 見る人・クローラごとに上流の集計を走らせない
    expect(init.cache).toBe("force-cache");
  });

  it("取れなかった・形の違う応答のときは null(ページは出し、ブラウザが取りに行く)", async () => {
    fetchMock.mockResolvedValueOnce(new Response('{"message":"error"}', { status: 500 }));
    expect(await getInitialWeeklyDeckUsage("2026-12-14", "first_sprite")).toBeNull();

    fetchMock.mockResolvedValueOnce(Response.json({ message: "ok" }));
    expect(await getInitialWeeklyDeckUsage("2026-12-14", "first_sprite")).toBeNull();
  });

  it("上限まで待っても届かなければ、待つのをやめて null を返す", async () => {
    vi.useFakeTimers();
    fetchMock.mockReturnValue(new Promise(() => {}));

    const pending = getInitialWeeklyDeckUsage("2026-12-14", "first_sprite");
    await vi.advanceTimersByTimeAsync(INITIAL_WEEKLY_DECK_USAGE_WAIT_MS);

    expect(await pending).toBeNull();
  });
});

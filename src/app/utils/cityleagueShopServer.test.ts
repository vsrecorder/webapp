import { afterEach, describe, expect, it, vi } from "vitest";

import { OfficialEventType } from "@app/types/official_event";
import {
  CityleagueShopApiType,
  CityleagueShopEventType,
  CityleagueShopType,
} from "@app/utils/cityleagueShop";
import { getScheduledCityleagueEvents } from "@app/utils/cityleagueUpcomingServer";
import { getJson, LIST_REVALIDATE_SECONDS } from "@app/utils/coreApi";
import { getDeckArchetypesByCodes } from "@app/utils/deckArchetypeServer";

// テストでは描画の外なので、React の cache を素通しにする(呼ぶたびに取りに行く)
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

vi.mock("@app/utils/coreApi", () => ({
  getJson: vi.fn(),
  LIST_REVALIDATE_SECONDS: 300,
}));
vi.mock("@app/utils/cityleagueUpcomingServer", () => ({
  getScheduledCityleagueEvents: vi.fn(),
}));
vi.mock("@app/utils/deckArchetypeServer", () => ({
  getDeckArchetypesByCodes: vi.fn(),
}));

const {
  getCityleagueShop,
  getCityleagueShops,
  getCityleagueShopWinners,
  getScheduledCityleagueEventsOfShop,
} = await import("@app/utils/cityleagueShopServer");

// API が返す形と、画面用に読み替えた形(店舗マスタと大会の表記が同じ店舗)
const apiShop = {
  shop_id: 18961,
  shop_name: "GIRAFULL 広島店",
  listed: true,
} as CityleagueShopApiType;
const shop: CityleagueShopType = { ...apiShop, venue_address: "", current: null };

const event = (
  id: number,
  overrides: Partial<CityleagueShopEventType> = {},
): CityleagueShopEventType => ({
  official_event_id: id,
  cityleague_schedule_id: "2027s2",
  league_type: 1,
  date: "2026-12-19T00:00:00+09:00",
  player_name: `選手${id}`,
  deck_code: `code-${id}`,
  ...overrides,
});

const archetype = (deckCode: string, name: string, variant: string | null = null) => ({
  deckCode,
  archetypeName: name,
  variantName: variant,
  label: variant ? `${name} ${variant}` : name,
  sprites: ["0887"],
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("getCityleagueShops", () => {
  it("店舗の一覧を、大会の一覧と同じ長さのキャッシュで取る", async () => {
    vi.mocked(getJson).mockResolvedValue({ count: 1, shops: [apiShop] });

    expect(await getCityleagueShops()).toEqual([shop]);
    expect(getJson).toHaveBeenCalledWith(
      "/api/v1beta/cityleague_results/shops",
      LIST_REVALIDATE_SECONDS,
    );
  });

  it("応答が無い(404)・形が違うときは、店舗が無いものとして扱う", async () => {
    vi.mocked(getJson).mockResolvedValue(null);
    expect(await getCityleagueShops()).toEqual([]);

    vi.mocked(getJson).mockResolvedValue({ count: 0, shops: null });
    expect(await getCityleagueShops()).toEqual([]);
  });

  it("取得の失敗は、そのまま例外にする(索引を 404 にしない)", async () => {
    vi.mocked(getJson).mockRejectedValue(new Error("core-apiserver responded 500"));

    await expect(getCityleagueShops()).rejects.toThrow("500");
  });
});

describe("getCityleagueShop", () => {
  it("店舗と大会を返す", async () => {
    const events = [event(2), event(1)];
    vi.mocked(getJson).mockResolvedValue({ shop: apiShop, count: 2, events });

    expect(await getCityleagueShop(18961)).toEqual({ shop, events });
    expect(getJson).toHaveBeenCalledWith(
      "/api/v1beta/cityleague_results/shops/18961",
      LIST_REVALIDATE_SECONDS,
    );
  });

  it("店舗が無い(404)・大会が無い・形が違うときは null(ページは 404)", async () => {
    vi.mocked(getJson).mockResolvedValue(null);
    expect(await getCityleagueShop(99999)).toBeNull();

    vi.mocked(getJson).mockResolvedValue({ shop: apiShop, count: 0, events: [] });
    expect(await getCityleagueShop(18961)).toBeNull();

    vi.mocked(getJson).mockResolvedValue({ shop: null, count: 1, events: [event(1)] });
    expect(await getCityleagueShop(18961)).toBeNull();
  });
});

describe("getCityleagueShopWinners", () => {
  const events = [
    event(4),
    event(3),
    event(2),
    // 2027 シーズンより前の大会は、分類を引かない
    event(1, { cityleague_schedule_id: "2026s4" }),
  ];

  it("分類の付く大会のデッキコードだけを照会し、呼び名と優勝の多いデッキを返す", async () => {
    vi.mocked(getDeckArchetypesByCodes).mockResolvedValue({
      "code-4": archetype("code-4", "ドラパルトex", "カーストボム型"),
      "code-3": archetype("code-3", "ドラパルトex"),
      // code-2 は分類が取れなかった(索引への取り込み待ち)
    });

    const winners = await getCityleagueShopWinners(events);

    expect(getDeckArchetypesByCodes).toHaveBeenCalledWith(["code-4", "code-3", "code-2"]);
    expect(winners.byEventId[4].playerName).toBe("選手4");
    expect(winners.byEventId[4].deckName).toContain("ドラパルトex");
    expect(winners.byEventId[4].deckName).toContain("カーストボム型");
    expect(winners.byEventId[3].deckName).toBe("ドラパルトex");
    // 分類が取れなかった大会・分類の無いシーズンの大会は、選手名だけ
    expect(winners.byEventId[2]).toEqual({ playerName: "選手2", deckName: "" });
    expect(winners.byEventId[1]).toEqual({ playerName: "選手1", deckName: "" });
    // 型は束ねて、主デッキごとに数える
    expect(winners.decks).toEqual([{ name: "ドラパルトex", spriteId: "0887", wins: 2 }]);
    expect(winners.classifiedEvents).toBe(2);
  });

  it("バトラボが応答しなくても、選手名だけで出す", async () => {
    vi.mocked(getDeckArchetypesByCodes).mockRejectedValue(new Error("timeout"));

    const winners = await getCityleagueShopWinners(events);

    expect(Object.keys(winners.byEventId)).toHaveLength(4);
    expect(winners.byEventId[4]).toEqual({ playerName: "選手4", deckName: "" });
    expect(winners.decks).toEqual([]);
    expect(winners.classifiedEvents).toBe(0);
  });

  it("分類の付く大会が無ければ、バトラボへ照会しない", async () => {
    const winners = await getCityleagueShopWinners([events[3]]);

    expect(getDeckArchetypesByCodes).not.toHaveBeenCalled();
    expect(winners.byEventId[1]).toEqual({ playerName: "選手1", deckName: "" });
  });
});

describe("getScheduledCityleagueEventsOfShop", () => {
  const scheduled = (id: number, shop_id: number, date: string) =>
    ({ id, shop_id, date: `${date}T00:00:00+09:00` }) as unknown as OfficialEventType;

  it("開催予定のうち、その店舗のものだけを開催日の早い順(同じ日は ID 順)に返す", async () => {
    vi.mocked(getScheduledCityleagueEvents).mockResolvedValue([
      scheduled(5, 18961, "2027-01-16"),
      scheduled(4, 10377, "2027-01-09"),
      scheduled(3, 18961, "2027-01-09"),
      scheduled(2, 18961, "2027-01-09"),
    ]);

    expect((await getScheduledCityleagueEventsOfShop(18961)).map((e) => e.id)).toEqual([2, 3, 5]);
  });

  it("取れなければ空にする(ページは出す)", async () => {
    vi.mocked(getScheduledCityleagueEvents).mockRejectedValue(new Error("down"));

    expect(await getScheduledCityleagueEventsOfShop(18961)).toEqual([]);
  });
});

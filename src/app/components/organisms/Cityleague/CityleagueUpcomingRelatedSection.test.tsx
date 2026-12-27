// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OfficialEventType } from "@app/types/official_event";

const getCityleagueShops = vi.fn();

// 取得だけ差し替える(日付や期間の計算は実物を使う)
vi.mock("@app/utils/cityleague", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/cityleague")>()),
  getOfficialEventsByTerm: async () => [],
  getAllCityleagueEventRefs: async () => [],
}));
vi.mock("@app/utils/cityleagueShopServer", () => ({
  getCityleagueShops: (...args: unknown[]) => getCityleagueShops(...args),
}));

const { default: CityleagueUpcomingRelatedSection } = await import(
  "@app/components/organisms/Cityleague/CityleagueUpcomingRelatedSection"
);

const EVENT = {
  id: 1170537,
  title: "シティリーグ2027 シーズン2",
  date: "2027-01-09T00:00:00+09:00",
  shop_id: 18961,
  shop_name: "GIRAFULL 広島店",
  prefecture_name: "広島県",
  league_title: "オープン",
} as unknown as OfficialEventType;

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("CityleagueUpcomingRelatedSection", () => {
  it("結果のある大会を開いたことのある店舗では、その店舗の結果の一覧へ送る", async () => {
    getCityleagueShops.mockResolvedValue([{ shop_id: 18961 }, { shop_id: 10377 }]);

    render((await CityleagueUpcomingRelatedSection({ event: EVENT }))!);

    expect(screen.getByRole("heading", { name: "この会場のこれまでの結果" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "GIRAFULL 広島店の結果" }).getAttribute("href")).toBe(
      "/cityleague_results/shops/18961",
    );
  });

  it("初めて開催する店舗(店舗のページが無い)では、リンクを出さない", async () => {
    getCityleagueShops.mockResolvedValue([{ shop_id: 10377 }]);

    // 並べる大会も無いので、節ごと出さない
    expect(await CityleagueUpcomingRelatedSection({ event: EVENT })).toBeNull();
  });

  it("店舗の一覧が取れなくても、落とさない", async () => {
    getCityleagueShops.mockRejectedValue(new Error("上流の障害"));

    expect(await CityleagueUpcomingRelatedSection({ event: EVENT })).toBeNull();
  });
});

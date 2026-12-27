// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import CityleagueShopList from "@app/components/templates/CityleagueShopList";

import { CityleagueShopType, groupCityleagueShopsByPrefecture } from "@app/utils/cityleagueShop";

const shop = (
  shop_id: number,
  shop_name: string,
  prefecture_id: number,
  prefecture_name: string,
  event_count: number,
  address = "",
): CityleagueShopType => ({
  shop_id,
  shop_name,
  prefecture_id,
  prefecture_name,
  address,
  url: "",
  event_shop_name: shop_name,
  listed: true,
  event_count,
  first_date: "2022-10-08T00:00:00+09:00",
  last_date: "2026-12-19T00:00:00+09:00",
  venue_address: "",
  current: null,
});

const groups = groupCityleagueShopsByPrefecture([
  shop(10377, "秋葉原チェルモ", 13, "東京都", 160, "台東区上野6-3-15"),
  shop(19083, "BOOKOFF 町田中央通り店", 13, "東京都", 53),
  shop(18961, "GIRAFULL 広島店", 34, "広島県", 33, "広島市中区紙屋町1丁目4－7"),
]);

afterEach(cleanup);

describe("CityleagueShopList", () => {
  it("見出し(h1)は 1 つで、店舗の数と説明を出す", () => {
    const { container } = render(<CityleagueShopList groups={groups} description="説明の文。" />);

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([
      "店舗から探す",
    ]);
    expect(container.textContent).toContain("説明の文。");
    expect(container.textContent).toContain("シティリーグを開催した店舗・会場 3件");
  });

  it("先頭の索引から、都道府県の見出しへ飛べる", () => {
    render(<CityleagueShopList groups={groups} description="" />);

    const index = screen.getByRole("navigation", { name: "都道府県から選ぶ" });

    expect(
      within(index)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["東京都2", "#pref-13"],
      ["広島県1", "#pref-34"],
    ]);
    expect(document.getElementById("pref-13")).not.toBeNull();
    expect(document.getElementById("pref-34")).not.toBeNull();
  });

  it("都道府県ごとに、店舗を大会の多い順に並べ、店舗のページへ送る", () => {
    render(<CityleagueShopList groups={groups} description="" />);

    const tokyo = document.getElementById("pref-13")!;

    expect(within(tokyo).getByRole("heading", { level: 2 }).textContent).toBe(
      "東京都2店舗・213大会",
    );
    expect(
      within(tokyo)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      // 住所は、見出しにある都道府県を繰り返さない
      ["秋葉原チェルモ台東区上野6-3-15160大会", "/cityleague_results/shops/10377"],
      ["BOOKOFF 町田中央通り店53大会", "/cityleague_results/shops/19083"],
    ]);
  });

  it("店舗が無ければ、その旨を出す", () => {
    const { container } = render(<CityleagueShopList groups={[]} description="" />);

    expect(container.textContent).toContain("掲載できる店舗がありません。");
    expect(screen.queryByRole("navigation", { name: "都道府県から選ぶ" })).toBeNull();
  });
});

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import TemplateCityleagueShop from "@app/components/templates/CityleagueShop";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import {
  CITYLEAGUE_SHOPS_PATH,
  CITYLEAGUE_SHOPS_TITLE,
  cityleagueShopDescription,
  cityleagueShopDisplayName,
  cityleagueShopPath,
  cityleagueShopTitle,
  otherCityleagueShopsInPrefecture,
  parseShopIdParam,
  summarizeCityleagueShopEvents,
} from "@app/utils/cityleagueShop";
import {
  getCityleagueShop,
  getCityleagueShops,
  getCityleagueShopWinners,
  getScheduledCityleagueEventsOfShop,
} from "@app/utils/cityleagueShopServer";
import { staticPageMetadata } from "@app/utils/staticPageMeta";

type Props = {
  params: Promise<{
    shopId: string;
  }>;
};

// 同じ都道府県のほかの店舗を何件並べるか(残りは索引のその都道府県へ送る)
const OTHER_SHOPS_LIMIT = 8;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shopId: shopIdParam } = await params;

  const shopId = parseShopIdParam(shopIdParam);
  const detail = shopId === null ? null : await getCityleagueShop(shopId);

  if (!detail) {
    return { title: "シティリーグ結果" };
  }

  // 本文と同じ取得なので、同じ描画の中では 1 回しか取りに行かない
  const winners = await getCityleagueShopWinners(detail.events);

  return staticPageMetadata({
    path: cityleagueShopPath(detail.shop.shop_id),
    title: cityleagueShopTitle(detail.shop),
    description: cityleagueShopDescription(
      detail.shop,
      summarizeCityleagueShopEvents(detail.events),
      winners.decks,
      winners.classifiedEvents,
    ),
  });
}

export default async function Page({ params }: Props) {
  const { shopId: shopIdParam } = await params;

  const shopId = parseShopIdParam(shopIdParam);

  if (shopId === null) {
    notFound();
  }

  // 店舗が無い・結果のある大会が無い店舗は、ページを出さない(インデックスさせない)
  const detail = await getCityleagueShop(shopId);

  if (!detail) {
    notFound();
  }

  const { shop, events } = detail;

  const [winners, scheduled, shops] = await Promise.all([
    getCityleagueShopWinners(events),
    getScheduledCityleagueEventsOfShop(shop.shop_id),
    // 同じ都道府県のほかの店舗は本文の付随物なので、取れなくてもページは出す
    getCityleagueShops().catch(() => []),
  ]);

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: CITYLEAGUE_SHOPS_TITLE, path: CITYLEAGUE_SHOPS_PATH },
    { name: cityleagueShopDisplayName(shop), path: cityleagueShopPath(shop.shop_id) },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />

      <TemplateCityleagueShop
        shop={shop}
        summary={summarizeCityleagueShopEvents(events)}
        winners={winners}
        scheduled={scheduled}
        otherShops={otherCityleagueShopsInPrefecture(shops, shop, OTHER_SHOPS_LIMIT)}
      />
    </>
  );
}

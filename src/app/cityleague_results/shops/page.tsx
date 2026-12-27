import type { Metadata } from "next";

import TemplateCityleagueShopList from "@app/components/templates/CityleagueShopList";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import {
  CITYLEAGUE_SHOPS_PATH,
  CITYLEAGUE_SHOPS_TITLE,
  cityleagueShopsDescription,
  groupCityleagueShopsByPrefecture,
} from "@app/utils/cityleagueShop";
import { getCityleagueShops } from "@app/utils/cityleagueShopServer";
import { staticPageMetadata } from "@app/utils/staticPageMeta";

// 開催月などの索引と同じ形の題名
const title = `${CITYLEAGUE_SHOPS_TITLE} - シティリーグ結果`;

export async function generateMetadata(): Promise<Metadata> {
  // 説明文に店舗の数を入れる。本文と同じ取得なので、同じ描画の中では 1 回しか取りに行かない
  const shops = await getCityleagueShops();

  return staticPageMetadata({
    path: CITYLEAGUE_SHOPS_PATH,
    title,
    description: cityleagueShopsDescription(shops),
  });
}

export default async function Page() {
  const shops = await getCityleagueShops();

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: CITYLEAGUE_SHOPS_TITLE, path: CITYLEAGUE_SHOPS_PATH },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />

      <TemplateCityleagueShopList
        groups={groupCityleagueShopsByPrefecture(shops)}
        description={cityleagueShopsDescription(shops)}
      />
    </>
  );
}

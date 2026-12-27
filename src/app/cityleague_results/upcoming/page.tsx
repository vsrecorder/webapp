import type { Metadata } from "next";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import TemplateCityleagueUpcomingList from "@app/components/templates/CityleagueUpcomingList";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import { CITYLEAGUE_UPCOMING_PATH } from "@app/utils/cityleagueUpcoming";
import {
  cityleagueUpcomingListDescription,
  groupCityleagueUpcomingByDate,
} from "@app/utils/cityleagueUpcomingList";
import { getScheduledCityleagueEvents } from "@app/utils/cityleagueUpcomingServer";
import { staticPageMetadata } from "@app/utils/staticPageMeta";

const title = "開催予定のシティリーグ一覧（日程・会場）";

export async function generateMetadata(): Promise<Metadata> {
  // 本文と同じ取得なので、同じ描画の中では 1 回しか取りに行かない
  const groups = groupCityleagueUpcomingByDate(await getScheduledCityleagueEvents());

  return staticPageMetadata({
    path: CITYLEAGUE_UPCOMING_PATH,
    title,
    description: cityleagueUpcomingListDescription(groups),
  });
}

/*
 * 開催予定のシティリーグの一覧。未ログインでも読める。
 *
 * このルートには loading.tsx を置かない(cityleague_results の下に置くと、配下の 404 が 200 で返る)。
 * 取得は一覧と同じ間隔(5 分)でキャッシュに載るので、待つのは切れた直後の 1 回だけ。
 */
export default async function Page() {
  const groups = groupCityleagueUpcomingByDate(await getScheduledCityleagueEvents());

  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "バトレコ", path: "/" },
          { name: "シティリーグ結果", path: "/cityleague_results" },
          { name: "開催予定のシティリーグ", path: CITYLEAGUE_UPCOMING_PATH },
        ])}
      />

      {/* 個別のページへ進んで戻ったとき、元の位置で見せる */}
      <ReturnPositionArea>
        <TemplateCityleagueUpcomingList groups={groups} />
      </ReturnPositionArea>
    </>
  );
}

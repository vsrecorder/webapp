import type { Metadata } from "next";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import ChampionsleagueDescriptionHints from "@app/components/organisms/Championsleague/ChampionsleagueDescriptionHints";
import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";
import CityleagueHubLinkMemory from "@app/components/organisms/Cityleague/CityleagueHubLinkMemory";
import CityleagueIndexList from "@app/components/organisms/Cityleague/CityleagueIndexList";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import {
  championsleagueHubHints,
  getChampionsleagueScheduleSummaries,
} from "@app/utils/championsleague";
import { formatTermRange } from "@app/utils/cityleague";
import { OG_SIZE, renderChampionsleagueListOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";

const title = "チャンピオンズリーグ・大型大会の結果一覧";
const description =
  "チャンピオンズリーグとポケモンジャパンチャンピオンシップス（PJCS）の結果を大会ごとに掲載しています。マスター／シニア／ジュニアの各リーグについて、優勝からベスト16までの入賞者のデッキコードとカードリストを確認できます。";

export async function generateMetadata(): Promise<Metadata> {
  const ogImageUrl = ogImageUrlFor(
    "championsleague_results",
    renderChampionsleagueListOgImage,
  );

  return {
    title,
    description,
    alternates: { canonical: "/cityleague_results/championsleagues" },
    openGraph: {
      url: "/cityleague_results/championsleagues",
      type: "website",
      title,
      description,
      locale: "ja_JP",
      siteName: "バトレコ",
      images: ogImageUrl ? [{ url: ogImageUrl, ...OG_SIZE, alt: title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      site: "@vsrecorder_mobi",
      title,
      description,
      images: ogImageUrl ? [ogImageUrl] : undefined,
    },
  };
}

export default async function Page() {
  const summaries = await getChampionsleagueScheduleSummaries();

  // 添える数は区分の数。1日目/2日目が別イベントの区分があるため、
  // イベント数で数えると「5区分」のように実際より多く出る。
  const items = summaries.map(({ schedule, leagueCount }) => ({
    href: `/cityleague_results/championsleagues/${schedule.id}`,
    title: schedule.title.trim(),
    subtitle: formatTermRange(schedule),
    count: leagueCount,
  }));

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: "大型大会の結果", path: "/cityleague_results/championsleagues" },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />

      {/* 個別の結果などへ進んで戻ったとき、元の位置で見せる */}
      <ReturnPositionArea>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
          <CityleagueHubHeader
            backHref="/cityleague_results"
            backLabel="シティリーグ結果"
            eyebrow="CHAMPIONS LEAGUE"
            title="大型大会の結果"
            subtitle="チャンピオンズリーグ / ポケモンジャパンチャンピオンシップス"
            count={items.length}
            countLabel="結果が登録された大会"
          />

          {items.length > 0 ? (
            // 押した先の題や区分の数を、大会ページの骨格へ引き継ぐ
            <CityleagueHubLinkMemory hubs={championsleagueHubHints(summaries)}>
              <CityleagueIndexList items={items} countUnit="区分" />
              <ChampionsleagueDescriptionHints
                schedules={summaries.map(({ schedule }) => schedule)}
              />
            </CityleagueHubLinkMemory>
          ) : (
            <p className="py-10 text-center text-small text-default-400">
              結果が登録された大型大会はまだありません。
            </p>
          )}
        </div>
      </ReturnPositionArea>
    </>
  );
}

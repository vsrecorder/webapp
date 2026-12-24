import type { Metadata } from "next";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";
import CityleagueHubLinkMemory from "@app/components/organisms/Cityleague/CityleagueHubLinkMemory";
import CityleagueIndexList from "@app/components/organisms/Cityleague/CityleagueIndexList";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import { getAllCityleagueEventRefs, toMonthKey } from "@app/utils/cityleague";
import { dateParamToMonthKey, formatMonthKey } from "@app/utils/cityleagueDate";
import { leadingCityleagueDays } from "@app/utils/cityleagueHubSkeletonHint";
import { toCityleagueDateRefs } from "@app/utils/cityleagueSkeletonHintServer";
import { OG_SIZE, renderCityleagueMonthListOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";

const title = "開催月から探す - シティリーグ結果";
const description =
  "シティリーグの結果を開催月ごとに一覧できます。過去に開催された全国のシティリーグを月単位でさかのぼり、優勝からベスト16までのデッキコードを確認できます。";

export async function generateMetadata(): Promise<Metadata> {
  const ogImageUrl = ogImageUrlFor(
    "cityleague_results/months",
    renderCityleagueMonthListOgImage,
  );

  return {
    title,
    description,
    alternates: { canonical: "/cityleague_results/months" },
    openGraph: {
      url: "/cityleague_results/months",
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
  const eventRefs = await getAllCityleagueEventRefs();

  const counts = new Map<string, number>();
  for (const ref of eventRefs) {
    const monthKey = toMonthKey(ref.date);
    counts.set(monthKey, (counts.get(monthKey) ?? 0) + 1);
  }

  // 新しい月から並べる。
  const items = [...counts.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monthKey, count]) => ({
      href: `/cityleague_results/months/${monthKey}`,
      title: formatMonthKey(monthKey),
      count,
    }));

  const daysByMonth = leadingCityleagueDays(toCityleagueDateRefs(eventRefs), dateParamToMonthKey);
  const hubs = Object.fromEntries(
    [...counts.entries()].map(([monthKey, count]) => [
      `/cityleague_results/months/${monthKey}`,
      { count, days: daysByMonth.get(monthKey) },
    ]),
  );

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: "開催月から探す", path: "/cityleague_results/months" },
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
            eyebrow="MONTH"
            title="開催月から探す"
            count={eventRefs.length}
          />

          {/* 押した先の題や日ごとの大会数を、そのページの骨格へ引き継ぐ */}
          <CityleagueHubLinkMemory hubs={hubs}>
            <CityleagueIndexList items={items} />
          </CityleagueHubLinkMemory>
        </div>
      </ReturnPositionArea>
    </>
  );
}

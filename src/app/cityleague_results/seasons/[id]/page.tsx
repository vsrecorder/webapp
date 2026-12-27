import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import CityleagueHubShareButtons from "@app/components/molecules/CityleagueHubShareButtons";
import CitationNote from "@app/components/organisms/Citation/CitationNote";
import CityleagueEventLinkList from "@app/components/organisms/Cityleague/CityleagueEventLinkList";
import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";
import CityleagueHubPager from "@app/components/organisms/Cityleague/CityleagueHubPager";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import {
  CityleagueTerm,
  formatTermRange,
  getCityleagueEventsInTerm,
  getCityleagueSeasons,
  toTermKey,
} from "@app/utils/cityleague";
import { getAdjacentCityleagueTerms } from "@app/utils/cityleagueAdjacentServer";
import { getCityleagueDateHints } from "@app/utils/cityleagueSkeletonHintServer";
import { getCityleagueWinnersInTerm, termWinnerDecksSentence } from "@app/utils/cityleagueWinner";
import { OG_SIZE, renderCityleagueTermOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

async function findSeason(id: string): Promise<CityleagueTerm | undefined> {
  const seasons = await getCityleagueSeasons();

  return seasons.find((season) => season.id === id);
}

// シーズン名自体が「シティリーグ2027 シーズン1」のように「シティリーグ」を含むので、
// ほかのハブの「…のシティリーグ入賞デッキ一覧」に合わせると重複する。「…の入賞デッキ一覧」にする
// 見出しは「の」の後ろで改行して見せる(CityleagueHubHeader の titleLines)。
// 1行のタイトル(<title>・OGP)は各行をつないだもの
function buildTitleLines(season: CityleagueTerm): string[] {
  return [`${season.title} の`, "入賞デッキ一覧"];
}

function buildTitle(season: CityleagueTerm): string {
  return buildTitleLines(season).join("");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;

  const season = await findSeason(id);

  if (!season) {
    return { title: "シティリーグ結果" };
  }

  const title = buildTitle(season);
  // 優勝の多いデッキを説明文にも入れる(本文と同じ取得なので、同じ描画の中では1回しか取りに行かない)
  const { decks } = await getCityleagueWinnersInTerm(season.from_date, season.to_date);
  const description = `${season.title}（${formatTermRange(season)}）に開催されたシティリーグの結果一覧です。${termWinnerDecksSentence(decks)}全国の店舗ごとに、優勝からベスト16までの入賞者のデッキコードを掲載しています。`;
  const path = `/cityleague_results/seasons/${season.id}`;

  const ogImageUrl = ogImageUrlFor(
    `cityleague_results/seasons/${season.id}-${toTermKey(season)}`,
    () => renderCityleagueTermOgImage(season.title, season),
  );

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      url: path,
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

export default async function Page({ params }: Props) {
  const { id } = await params;

  const season = await findSeason(id);

  if (!season) {
    notFound();
  }

  // 各行に添える優勝者。大会の一覧を待たずに取り始める
  const winnersPromise = getCityleagueWinnersInTerm(season.from_date, season.to_date);

  const events = await getCityleagueEventsInTerm(season.from_date, season.to_date);

  const [dateHints, adjacent, winners] = await Promise.all([
    getCityleagueDateHints(events),
    getAdjacentCityleagueTerms("seasons", season.id),
    winnersPromise,
  ]);

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: "シーズンから探す", path: "/cityleague_results/seasons" },
    { name: season.title, path: `/cityleague_results/seasons/${season.id}` },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />

      {/* 個別の結果などへ進んで戻ったとき、元の位置で見せる */}
      <ReturnPositionArea>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
          <CityleagueHubHeader
            backHref="/cityleague_results/seasons"
            backLabel="シーズンから探す"
            eyebrow="SEASON"
            title={buildTitle(season)}
            titleLines={buildTitleLines(season)}
            subtitle={formatTermRange(season)}
            count={events.length}
            actions={
              <CityleagueHubShareButtons
                path={`/cityleague_results/seasons/${season.id}`}
                title={buildTitle(season)}
                utmCampaign="cityleague_season"
              />
            }
          />

          <CityleagueEventLinkList
            events={events}
            winners={winners.byEventId}
            dateHints={dateHints}
          />

          {/* 前のシーズン・次のシーズンへ。索引へ戻らずに続けて見られるようにする */}
          <CityleagueHubPager axis="シーズン" {...adjacent} />

          {/* 記事や動画で引用する人へ: コピーできる出典の一行と、引用の条件へのリンク */}
          <CitationNote path={`/cityleague_results/seasons/${season.id}`} title={buildTitle(season)} placement="cityleague_season" />
        </div>
      </ReturnPositionArea>
    </>
  );
}

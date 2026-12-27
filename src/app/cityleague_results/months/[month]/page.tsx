import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import CityleagueHubShareButtons from "@app/components/molecules/CityleagueHubShareButtons";
import CitationNote from "@app/components/organisms/Citation/CitationNote";
import CityleagueEventLinkList from "@app/components/organisms/Cityleague/CityleagueEventLinkList";
import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";
import CityleagueHubPager from "@app/components/organisms/Cityleague/CityleagueHubPager";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import { getCityleagueEventsInTerm, monthKeyToTerm } from "@app/utils/cityleague";
import { getAdjacentCityleagueMonths } from "@app/utils/cityleagueAdjacentServer";
import { cityleagueMonthTitleLines, formatMonthKey } from "@app/utils/cityleagueDate";
import { getCityleagueDateHints } from "@app/utils/cityleagueSkeletonHintServer";
import { getCityleagueWinnersInTerm, termWinnerDecksSentence } from "@app/utils/cityleagueWinner";
import { OG_SIZE, renderCityleagueMonthOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";

type Props = {
  params: Promise<{
    month: string;
  }>;
};

// 見出しは「の」の後ろで改行して見せる(CityleagueHubHeader の titleLines)。
// 1行のタイトル(<title>・OGP)は各行をつないだもの
function buildTitle(monthKey: string): string {
  return cityleagueMonthTitleLines(monthKey).join("");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { month } = await params;

  const term = monthKeyToTerm(month);

  if (!term) {
    return { title: "シティリーグ結果" };
  }

  const title = buildTitle(month);
  // 優勝の多いデッキを説明文にも入れる(本文と同じ取得なので、同じ描画の中では1回しか取りに行かない)
  const { decks } = await getCityleagueWinnersInTerm(term.fromDate, term.toDate);
  const description = `${formatMonthKey(month)}に開催された全国のシティリーグの結果一覧です。${termWinnerDecksSentence(decks)}店舗ごとに、優勝からベスト16までの入賞者のデッキコードを掲載しています。`;
  const path = `/cityleague_results/months/${month}`;

  // 形式さえ合えばどの月でも URL になるため、結果のある月だけ画像を作る
  // (存在しない月のURLを叩かれるたびに、ストレージへ画像を置かせないため)。
  // 本文と同じ取得なので、同じ描画の中では1回しか取りに行かない(メモ化)。
  const events = await getCityleagueEventsInTerm(term.fromDate, term.toDate);
  const ogImageUrl =
    events.length > 0
      ? ogImageUrlFor(`cityleague_results/months/${month}`, () =>
          renderCityleagueMonthOgImage(formatMonthKey(month)),
        )
      : null;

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
  const { month } = await params;

  const term = monthKeyToTerm(month);

  if (!term) {
    notFound();
  }

  // 各行に添える優勝者。大会の一覧を待たずに取り始める
  // (下で 404 に流れると待たれないままになるが、この取得は失敗しても空を返すので拒否は残らない)
  const winnersPromise = getCityleagueWinnersInTerm(term.fromDate, term.toDate);

  const events = await getCityleagueEventsInTerm(term.fromDate, term.toDate);

  // 存在しない月（結果0件）のページをインデックスさせないため、404 にする。
  if (events.length === 0) {
    notFound();
  }

  const [dateHints, adjacent, winners] = await Promise.all([
    getCityleagueDateHints(events),
    getAdjacentCityleagueMonths(month),
    winnersPromise,
  ]);

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: "開催月から探す", path: "/cityleague_results/months" },
    { name: formatMonthKey(month), path: `/cityleague_results/months/${month}` },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />

      {/* 個別の結果などへ進んで戻ったとき、元の位置で見せる */}
      <ReturnPositionArea>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
          <CityleagueHubHeader
            backHref="/cityleague_results/months"
            backLabel="開催月から探す"
            eyebrow="MONTH"
            title={buildTitle(month)}
            titleLines={cityleagueMonthTitleLines(month)}
            count={events.length}
            actions={
              <CityleagueHubShareButtons
                path={`/cityleague_results/months/${month}`}
                title={buildTitle(month)}
                utmCampaign="cityleague_month"
              />
            }
          />

          <CityleagueEventLinkList
            events={events}
            winners={winners.byEventId}
            dateHints={dateHints}
          />

          {/* 前の月・次の月へ。索引へ戻らずに続けて見られるようにする */}
          <CityleagueHubPager axis="月" {...adjacent} />

          {/* 記事や動画で引用する人へ: コピーできる出典の一行と、引用の条件へのリンク */}
          <CitationNote path={`/cityleague_results/months/${month}`} title={buildTitle(month)} placement="cityleague_month" />
        </div>
      </ReturnPositionArea>
    </>
  );
}

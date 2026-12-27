import { cache } from "react";
import type { Metadata } from "next";

import TemplateDeckMeta from "@app/components/templates/DeckMeta";

import {
  DECK_META_DESCRIPTION,
  deckMetaRankingDescription,
  deckMetaRankingTitle,
} from "@app/utils/deckMetaText";
import {
  deckMetaRankingOgImageUrl,
  deckMetaTrendOgImageUrl,
} from "@app/utils/deckMetaOg";
import { OG_SIZE } from "@app/utils/ogImage";
import { currentWeekValue, sundayOfWeekValue, weekRangeLabel } from "@app/utils/week";
import { trendRangeFromQuery, trendWeekCount } from "@app/utils/weeklyDeckUsageTrend";
import {
  getInitialWeeklyDeckUsage,
  initialWeeklyDeckUsageQuery,
} from "@app/utils/weeklyDeckUsageUpstream";

type SearchParams = Record<string, string | string[] | undefined>;

type Props = {
  searchParams: Promise<SearchParams>;
};

/*
 * 最初に出す週のランキング。題名・説明(generateMetadata)とページの両方が使うので、
 * 1 回の要求の中では 1 度だけ取る(取得そのものは Data Cache 経由。ここで束ねるのは待ちの上限の時計)。
 */
const getInitialRanking = cache(getInitialWeeklyDeckUsage);

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

// "2026-09-14" → "9/14"
function shortDate(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
}

/*
 * SNS でシェアされたときのカード(og:*)は、表示中のタブと週・期間に合わせる。
 * URL の値は画面(ランキングの週セレクタ・推移の期間)と同じ規則で検証してから使い、
 * 画面で選べない値は画面と同じく既定へ寄せる(OGP 画像のキーにもなるため、
 * 任意の値を受け付けると画像を際限なく作らせられる)。
 *
 * 検索結果に出すページは1つなので、canonical はどの表示でも /deck_meta のまま。
 * og:url だけ表示中の状態(view・週・期間)を持たせ、シェアした先で同じ表示を開けるようにする。
 *
 * タブの題名・検索結果の見出しと説明は、ランキングでは週と上位のデッキを入れる
 * (文の作りと理由は utils/deckMetaText)。SNS のカードの題名は従来の文のまま。
 */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const currentWeek = currentWeekValue();

  // SNS のカードの題名(og:title)
  let title: string;
  // タブ・検索結果の題名
  let pageTitle: string;
  let description: string;
  let query: URLSearchParams;
  let ogImageUrl: string | null;

  if (first(params.view) === "trend") {
    const range = trendRangeFromQuery(first(params.from), first(params.to), currentWeek);
    const rangeLabel = `${shortDate(range.from)}〜${shortDate(sundayOfWeekValue(range.to))}`;

    title = `使用率順位の推移（${rangeLabel}）`;
    pageTitle = `ポケカ環境のデッキ使用率 順位の推移（${rangeLabel}）`;
    description = `バトレコの対戦記録から集計した、デッキ使用率ランキングの順位の推移です（${rangeLabel}の${trendWeekCount(range)}週）。1体目のポケモンでまとめた集計の上位30位を週ごとに線でつないでいます。`;
    query = new URLSearchParams({ view: "trend", from: range.from, to: range.to });
    ogImageUrl = deckMetaTrendOgImageUrl(range);
  } else {
    // ランキングの週セレクタと同じく、選べる週(今週を含む直近12週)以外は先週にする
    const { week, grouping } = initialWeeklyDeckUsageQuery(
      first(params.week),
      first(params.grouping),
    );

    const initial = await getInitialRanking(week, grouping);

    title = `デッキ使用率ランキング（${weekRangeLabel(week)}の週）`;
    pageTitle = deckMetaRankingTitle(week);
    description = initial ? deckMetaRankingDescription(week, initial.stat) : DECK_META_DESCRIPTION;
    query = new URLSearchParams({ week, grouping });
    ogImageUrl = deckMetaRankingOgImageUrl(week, grouping);
  }

  const url = `/deck_meta?${query.toString()}`;

  return {
    title: pageTitle,
    description,
    alternates: {
      canonical: "/deck_meta",
    },
    openGraph: {
      url,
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

/*
 * 非会員も閲覧できる公開ページのため、auth() は呼ばない。
 *
 * ランキングは、最初に出す週のぶんをここで取って HTML に載せる(検索エンジンが読めるように。
 * 理由と上限は getInitialWeeklyDeckUsage)。推移のタブを開いた URL(view=trend)でも、
 * ランキングのパネルは隠れた状態で描かれるので同じように渡す。
 * 取れなければ null で、パネルはこれまでどおり自分で取りに行く。
 */
export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  const { week, grouping } = initialWeeklyDeckUsageQuery(
    first(params.week),
    first(params.grouping),
  );

  return <TemplateDeckMeta initialRanking={await getInitialRanking(week, grouping)} />;
}

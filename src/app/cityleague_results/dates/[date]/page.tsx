import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import CityleagueHubShareButtons from "@app/components/molecules/CityleagueHubShareButtons";
import CitationNote from "@app/components/organisms/Citation/CitationNote";
import CityleagueDateEventTabs from "@app/components/organisms/Cityleague/CityleagueDateEventTabs";
import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";
import CityleagueHubLinkMemory from "@app/components/organisms/Cityleague/CityleagueHubLinkMemory";
import CityleagueHubPager from "@app/components/organisms/Cityleague/CityleagueHubPager";
import CityleagueLabLink from "@app/components/organisms/Cityleague/CityleagueLabLink";
import CityleagueMonthLink from "@app/components/organisms/Cityleague/CityleagueMonthLink";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import { getAllCityleagueEventRefs, getCityleagueEventsInTerm } from "@app/utils/cityleague";
import { getAdjacentCityleagueDates } from "@app/utils/cityleagueAdjacentServer";
import {
  cityleagueDateTitleLines,
  dateParamToMonthKey,
  formatDateParam,
  parseDateParam,
} from "@app/utils/cityleagueDate";
import { getCityleagueDateResults } from "@app/utils/cityleagueDateResultsServer";
import {
  dateWinnersLine,
  dateWinnersOfResults,
  dateWinnersSentence,
} from "@app/utils/cityleagueDateShare";
import { getDateWinnerDecks } from "@app/utils/cityleagueDateWinnersServer";
import { summarizeCityleagueHub } from "@app/utils/cityleagueHubSkeletonHint";
import { isDeckArchetypeDate } from "@app/utils/deckArchetype";
import { toCityleagueDateRefs } from "@app/utils/cityleagueSkeletonHintServer";
import { OG_SIZE, renderCityleagueDateOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";
import { vslabEventDatePageUrl } from "@app/utils/vslabPages";

/*
 * 開催日の OGP 画像のキーの改訂番号。集計の仕方を直して、既に置いた画像を作り直させたいときに上げる。
 * 2: 分類の取り込み待ちの間に描いて優勝デッキが欠けた画像を作り直す(2026-09-28 など)
 */
const DATE_OG_REVISION = 2;

type Props = {
  params: Promise<{
    date: string;
  }>;
};

// 見出し(h1)・OGP・シェアの題は、見出しの各行をつないだもの
function buildTitle(dateLabel: string): string {
  return cityleagueDateTitleLines(dateLabel).join("");
}

/*
 * その日の大会と、全リーグの結果(入賞デッキ・デッキの種類つき)。
 *
 * 題名・説明(generateMetadata)とページの両方が使うので、1 回の要求の中では 1 度だけ取る。
 * 結果は一覧と同じ結果カードを並べるためにページが元から取っているもので、説明文に優勝デッキを
 * 入れるために取得を足してはいない。
 */
const getDateContent = cache(async (dateParam: string) => {
  // 開催月ページと同じく、結果が登録された会場(店舗名・都道府県・リーグ区分、個別ページへのリンク)
  const events = await getCityleagueEventsInTerm(dateParam, dateParam);
  const dateResults =
    events.length > 0 ? await getCityleagueDateResults(dateParam, events) : null;

  return {
    events,
    dateResults,
    // 優勝デッキを主デッキごとに数えたもの(多い順)。分類の無い旧シーズンの日は空
    winners: dateResults
      ? dateWinnersOfResults(dateResults.results, dateResults.deckArchetypes)
      : [],
  };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { date } = await params;
  const dateParam = parseDateParam(date);

  if (!dateParam) {
    return { title: "シティリーグ結果" };
  }

  const dateLabel = formatDateParam(dateParam);
  const title = buildTitle(dateLabel);
  const path = `/cityleague_results/dates/${dateParam}`;

  // 形式さえ合えばどの日でも URL になるため、結果のある日だけ画像を作る
  // (存在しない日の URL を叩かれるたびに、ストレージへ画像を置かせないため)。
  // 本文と同じ取得なので、同じ描画の中では1回しか取りに行かない(メモ化)。
  const { events, winners } = await getDateContent(dateParam);

  /*
   * タブ・検索結果の題名と説明には、大会数とその日の優勝デッキを入れる
   * (「◯月◯日 シティリーグ 優勝デッキ」で探す人に、開く前に答えが見えるように。
   * 2026-11-29〜12-27 の検索からこのページ群への着地は 4 件だった)。
   * 見出し・SNS のカードの題は従来の文のまま。
   */
  const pageTitle =
    events.length > 0
      ? `${dateLabel}のシティリーグ結果｜優勝・入賞デッキ一覧（${events.length}大会）`
      : title;
  const description = `${dateLabel}に開催された全国のシティリーグ${
    events.length > 0 ? `${events.length}大会` : ""
  }の結果一覧です。${dateWinnersSentence(winners)}店舗ごとに、優勝からベスト16までの入賞者のデッキコードを掲載しています。`;
  /*
   * 画像にはその日の優勝デッキ(デッキ分類ごとの優勝回数)を載せる。結果は開催日のあとに
   * 少しずつ登録されるので、大会数をキーに含めて、増えたら新しい画像を作らせる
   * (画像は一度置いたら作り直さないため。ogStorage)。優勝デッキの集計は画像を作るときにだけ走る。
   *
   * 分類(バトラボの索引)は結果の登録より遅れるので、まだ分類の無い優勝デッキがあるうちは描かずに
   * 待つ(null。ogStorage が数分おきに描き直す)。待ちきれないとき(giveUp)は手元の分で描く。
   */
  const ogImageUrl =
    events.length > 0
      ? ogImageUrlFor(
          `cityleague_results/dates/${dateParam}-n${events.length}-r${DATE_OG_REVISION}`,
          async ({ giveUp }) => {
            const { winners, pending } = await getDateWinnerDecks(events);
            if (pending > 0 && !giveUp) return null;
            return renderCityleagueDateOgImage(dateLabel, winners, events.length);
          },
        )
      : null;

  return {
    title: pageTitle,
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
  const { date } = await params;
  const dateParam = parseDateParam(date);

  if (!dateParam) {
    notFound();
  }

  const { events, dateResults, winners } = await getDateContent(dateParam);

  // 結果の無い日(開催が無い日・まだ登録されていない日)のページをインデックスさせないため、404 にする
  if (events.length === 0) {
    notFound();
  }

  const adjacent = await getAdjacentCityleagueDates(dateParam);

  // バトラボにこの日のページがあるか(分類はバトラボの索引から引くので、届いていれば向こうに大会がある)
  const hasLabPage = Object.keys(dateResults?.deckArchetypes ?? {}).length > 0;

  const dateLabel = formatDateParam(dateParam);
  const monthKey = dateParamToMonthKey(dateParam);
  const monthRefs = toCityleagueDateRefs(await getAllCityleagueEventRefs()).filter(
    (ref) => dateParamToMonthKey(ref.dateParam) === monthKey,
  );

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: "開催日から探す", path: "/cityleague_results/dates" },
    { name: dateLabel, path: `/cityleague_results/dates/${dateParam}` },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
        <CityleagueHubHeader
          backHref="/cityleague_results/dates"
          backLabel="開催日から探す"
          eyebrow="DATE"
          title={buildTitle(dateLabel)}
          titleLines={cityleagueDateTitleLines(dateLabel)}
          /*
           * その日の優勝デッキの内訳(全リーグ・主デッキごと)。カードを 1 枚ずつ見なくても、
           * その日に何が勝ったかが分かる。1 行に収め、はみ出しは「…」にする(内訳の全文は HTML にある)。
           * デッキの種類が付く日は、数えられる優勝がまだ無くても行を出す。読み込み中の形が
           * 日付だけで行の有無を決めるので、行を消すと差し替わるときに下が動く。
           */
          subtitle={
            winners.length > 0
              ? `優勝デッキ：${dateWinnersLine(winners)}`
              : isDeckArchetypeDate(dateParam)
                ? "優勝デッキ：集計中"
                : undefined
          }
          subtitleSingleLine
          count={events.length}
          actions={
            <CityleagueHubShareButtons
              path={`/cityleague_results/dates/${dateParam}`}
              title={buildTitle(dateLabel)}
              utmCampaign="cityleague_date"
            />
          }
        />

        {/* その日の結果を、一覧と同じカードでまとめて見せる。合計だけでは各リーグの開催規模が
            分からないため、タブでリーグ別に絞り込める */}
        <CityleagueDateEventTabs
          // 開催日ごとに作り直す(タブや戻り位置の状態を別の日へ持ち越さない)
          key={dateParam}
          dateParam={dateParam}
          events={events}
          results={dateResults?.results}
          deckArchetypes={dateResults?.deckArchetypes}
        />

        {/* 前の開催日・次の開催日へ。索引へ戻らずに続けて見られるようにする */}
        <CityleagueHubPager axis="開催日" {...adjacent} />

        {/* 押した先の日ごとの大会数を、開催月のページの骨格へ引き継ぐ */}
        <CityleagueHubLinkMemory
          hubs={{ [`/cityleague_results/months/${monthKey}`]: summarizeCityleagueHub(monthRefs) }}
        >
          <CityleagueMonthLink monthKey={monthKey} />
        </CityleagueHubLinkMemory>

        {/*
          同じ日のバトラボのページ(全会場のデッキ種類の内訳・優勝デッキ)。こちらは会場ごとの結果を並べ、
          種類ごとに数えた内訳は向こうにある。分類が 1 件でも届いている日にだけ出す。結果はバトラボの
          索引より先に入るので、日付だけで出すと、取り込みを待っているあいだ行き先が 404 になる。
        */}
        {hasLabPage && (
          <CityleagueLabLink
            href={vslabEventDatePageUrl(dateParam)}
            label={`${dateLabel}のデッキ種類の内訳をバトラボで見る`}
          />
        )}

        {/* 記事や動画で引用する人へ: コピーできる出典の一行と、引用の条件へのリンク */}
        <CitationNote path={`/cityleague_results/dates/${dateParam}`} title={buildTitle(dateLabel)} placement="cityleague_date" />
      </div>
    </>
  );
}

import { Suspense } from "react";

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import CityleagueRelatedSection from "@app/components/organisms/Cityleague/CityleagueRelatedSection";
import CityleagueResultDetailSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultDetailSkeleton";
import TemplateCityleagueResultByOfficialEventId from "@app/components/templates/CityleagueResultByOfficialEventId";

import { CityleagueResultType } from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import {
  formatEventDate,
  getCityleagueResultByOfficialEventId,
  getOfficialEventById,
} from "@app/utils/cityleague";
import { formatDateParam, toDateParam } from "@app/utils/cityleagueDate";
import { cityleagueResultTitle } from "@app/utils/cityleagueResultDetail";
import { OG_SIZE, renderCityleagueEventOgImage } from "@app/utils/ogImage";
import { serializeJsonLd } from "@app/utils/breadcrumb";
import {
  cityleagueEventOgName,
  eventOgWinner,
  NO_DECK_CODE_OG_WINNER,
} from "@app/utils/cityleagueEventOg";
import {
  arrivedDeckNames,
  DECK_SUMMARY_WAIT_MS,
  cityleagueResultHint,
  DescriptionWinner,
  getDescriptionWinner,
  isEventAwaitingArchetypes,
  settleDeckSummaries,
  watchDeckSummaries,
} from "@app/utils/cityleagueResultServer";
import { isDeckArchetypeSeason, labArchetypeLinks } from "@app/utils/deckArchetype";
import { getDeckArchetypesByEvent } from "@app/utils/deckArchetypeServer";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";
import { ogImageUrlFor } from "@app/utils/ogStorage";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

function buildDescription(event: OfficialEventType, winner: DescriptionWinner | null): string {
  const winnerText = winner
    ? winner.deckName
      ? `優勝は${winner.playerName}選手（${winner.deckName}）。`
      : `優勝は${winner.playerName}選手。`
    : "";

  return `${formatEventDate(event.date)}に${event.prefecture_name}の${event.shop_name}で開催された${event.title}（${event.league_title}リーグ）の結果です。${winnerText}優勝からベスト16までの入賞者のデッキコードとカードリストを掲載しています。`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const officialEventId = Number(id);

  if (!Number.isInteger(officialEventId)) {
    return { title: "シティリーグ結果" };
  }

  // 本文と同じ URL・オプションの fetch なので、同じ描画の中では1回しか取りに行かない(メモ化)。
  const [event, cityleagueResult] = await Promise.all([
    getOfficialEventById(officialEventId),
    getCityleagueResultByOfficialEventId(officialEventId),
  ]);

  // 本文が 404 になる大会では、説明文や OGP 画像を作らない
  if (
    !event ||
    (cityleagueResult && (await isEventAwaitingArchetypes(officialEventId, cityleagueResult)))
  ) {
    return { title: "シティリーグ結果" };
  }

  // 優勝デッキは description のために引くもので、題名のために待ち時間は増えない
  const winner = await getDescriptionWinner(officialEventId, cityleagueResult);
  const title = cityleagueResultTitle(event, winner?.deckName);
  const description = buildDescription(event, winner);
  const path = `/cityleague_results/${event.id}`;

  // 優勝デッキの分類が分かれば、画像にスプライトとデッキ名を載せる。分類は description のために
  // 既に引いてあるので、画像のために待ち時間は増えない。キーは載せる中身ごとに変わる(cityleagueEventOg)。
  // 優勝者がデッキコードを掲載していなければ、入賞カードと同じく unknown の 2 枠と「デッキコード未掲載」を載せる
  const ogWinner =
    eventOgWinner(winner?.archetype) ?? (winner?.missingDeckCode ? NO_DECK_CODE_OG_WINNER : null);
  const ogImageUrl = ogImageUrlFor(cityleagueEventOgName(event.id, ogWinner), () =>
    renderCityleagueEventOgImage(event, ogWinner),
  );

  return {
    title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      url: path,
      type: "article",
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
  const officialEventId = Number(id);

  if (!Number.isInteger(officialEventId)) {
    notFound();
  }

  // カード内訳を待つ上限は、描画を始めた時点から数える(下の settleDeckSummaries)
  const deckSummaryLimit = AbortSignal.timeout(DECK_SUMMARY_WAIT_MS);

  // 検索エンジンに結果本文を読ませるため、クライアントではなくサーバ側で取得する。
  const [event, cityleagueResult] = await Promise.all([
    getOfficialEventById(officialEventId),
    getCityleagueResultByOfficialEventId(officialEventId),
  ]);

  if (!event || !cityleagueResult) {
    notFound();
  }

  /*
   * 構造化データ(と description)に載せる優勝デッキと、分類が揃っているか(揃っていなければ 404)だけ、ここで待つ。
   *
   * generateMetadata が同じ取得をしているので、1回の描画の中では fetch がまとめられ、
   * 上流への往復は増えない。入賞16件のカード内訳を全部待つのとは桁が違う
   * (デッキ分類は大会単位の 1 本で、本文側の取得とも同じ URL なのでまとめられる)。
   */
  // カード内訳は先に投げておく(本文と同じ fetch)。優勝デッキを待つあいだに届いたぶんは、骨格の呼び名に使う
  const deckSummaryBoard = watchDeckSummaries(officialEventId, cityleagueResult);

  const [winner, isAwaiting] = await Promise.all([
    getDescriptionWinner(officialEventId, cityleagueResult),
    isEventAwaitingArchetypes(officialEventId, cityleagueResult),
  ]);

  if (isAwaiting) {
    notFound();
  }

  /*
   * カード内訳が揃うのを、上限(0.4 秒)まで待ってから流す。
   *
   * 待たずに流すと、内訳がキャッシュに無い大会では、下の fallback(呼び名の欠けた骨格)が先に届く。
   * 画面の中のリンクから来たときは、手がかりを待っている骨格(loading.tsx)より先にそれが出てしまい、
   * 実体に差し替わるときにずれる。キャッシュにある大会(ほとんど)では数 ms。URL から直接開いたときは
   * layout が同じ上限まで待っているので、最初の表示は遅れない。
   */
  const deckSummariesSettled = await settleDeckSummaries(deckSummaryBoard, deckSummaryLimit);

  const domain = process.env.VSRECORDER_DOMAIN;
  const pageUrl = `https://${domain}/cityleague_results/${event.id}`;
  const dateParam = toDateParam(event.date);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Event",
        name: `${event.title} ${event.shop_name}`,
        description: buildDescription(event, winner),
        startDate: String(event.started_at),
        eventStatus: "https://schema.org/EventScheduled",
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        url: pageUrl,
        location: {
          "@type": "Place",
          name: event.shop_name,
          address: {
            "@type": "PostalAddress",
            addressCountry: "JP",
            addressRegion: event.prefecture_name,
            streetAddress: event.address,
          },
        },
        superEvent: {
          "@type": "Event",
          name: event.title,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "バトレコ",
            item: `https://${domain}`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "シティリーグ結果",
            item: `https://${domain}/cityleague_results`,
          },
          // 開催日のページを階層に挟む(その日の全会場の結果をまとめたページ。末尾の
          // 「◯日の結果」のリンクと同じ行き先)。大会は「その日の結果」の中の1件という位置づけになる
          {
            "@type": "ListItem",
            position: 3,
            name: formatDateParam(dateParam),
            item: `https://${domain}/cityleague_results/dates/${dateParam}`,
          },
          {
            "@type": "ListItem",
            position: 4,
            name: `${event.title} ${event.shop_name}`,
            item: pageUrl,
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      {/*
       * 入賞デッキのカード内訳は、上限(上の settleDeckSummaries)を過ぎたら、待たずに流す。
       *
       * 内訳は deckcard-api がデッキコードごとに引くもので、キャッシュに無いものは
       * 公式サイトへ取りに行く(1件 0.4秒前後)。1ページに16件並ぶため、これを待ってから
       * HTML を返すと本番で平均1.0秒・最大8.4秒かかっていた(nginx ログ7日ぶん、
       * 他のページは0.04〜0.13秒)。
       *
       * ここで区切ると、戻り導線・イベント情報・順位・選手名・デッキ画像は先に届き、
       * カード内訳は後から流れて差し替わる。内訳は本文の付随物なので、
       * 先に出せるものを止めておく理由が無い。検索エンジンもストリーミングされた
       * 最終的な HTML を読むため、テキストは従来どおり載る。
       */}
      {/* 関連する大会などへ進んで戻ったとき、元の位置で見せる */}
      <ReturnPositionArea>
        {deckSummariesSettled ? (
          /*
           * 内訳が揃っていれば、区切らずに本文を出す(本文が待つ取得は、もうどれも済んでいる)。
           *
           * ここを Suspense で区切ると、本文が数 ms 遅れて別のかたまりで届いたときに、ブラウザが
           * その隙に fallback を出してしまう。React は出したばかりの fallback を 0.3 秒は消さないので、
           * 本文が届いているのに骨格が 0.3 秒出ることになる(内訳をキャッシュから読んだ直後に起きた)。
           */
          <ResultsWithDeckSummaries event={event} cityleagueResult={cityleagueResult} />
        ) : (
          <Suspense
            fallback={
              // 大会と入賞はもう分かっているので、骨格にも本当の中身を出す。棒が残るのは入賞カードと、
              // カード内訳がまだ届いていなくて呼び名が決まらないデッキ(分類の無いもの)だけ
              <CityleagueResultDetailSkeleton
                withDeckArchetype={isDeckArchetypeSeason(cityleagueResult.cityleague_schedule_id)}
                hint={cityleagueResultHint(
                  event,
                  cityleagueResult,
                  winner
                    ? { ...arrivedDeckNames(deckSummaryBoard), ...winner.deckNames }
                    : undefined,
                )}
              />
            }
          >
            <ResultsWithDeckSummaries event={event} cityleagueResult={cityleagueResult} />
          </Suspense>
        )}
      </ReturnPositionArea>
    </>
  );
}

// 入賞デッキのカード内訳とデッキの種類を待ってから、結果本体を描く
async function ResultsWithDeckSummaries({
  event,
  cityleagueResult,
}: {
  event: OfficialEventType;
  cityleagueResult: CityleagueResultType;
}) {
  /*
   * デッキの種類(バトラボのデッキ分類)はカード内訳と並べて待つ。
   *
   * 分類は 2027 シーズン以降の大会にしか付かないので、それより前のイベントは引かない
   * (vslab は旧シーズンを扱わず「無い」と答えるだけ。理由は utils/deckArchetype)。
   * 取れなくても空の辞書が返り、種類の行が無いだけでページは出る。
   */
  const [deckSummaries, deckArchetypes] = await Promise.all([
    getDeckSummaries(cityleagueResult.results.map((result) => result.deck_code)),
    isDeckArchetypeSeason(cityleagueResult.cityleague_schedule_id)
      ? getDeckArchetypesByEvent(event.id)
      : Promise.resolve({}),
  ]);

  return (
    <TemplateCityleagueResultByOfficialEventId
      event={event}
      cityleagueResult={cityleagueResult}
      deckSummaries={deckSummaries}
      deckArchetypes={deckArchetypes}
      /*
       * 末尾の関連リンクも待たずに流す。
       *
       * 同じ Suspense の中に置くと、結果本文がカード内訳と関連リンクの「遅い方」に
       * 律速される。関連リンクは結果が登録済みの全イベント(数千件)と同じ月の
       * イベント一覧を突き合わせて作るもので、キャッシュが冷えていると本文より
       * 遅くなりうる。ページ末尾にあり初期表示に要らないので、後から流し込む。
       */
      relatedSection={
        // props で渡す Suspense には key を付ける(理由は一覧ページ側のコメント)
        <Suspense key="related" fallback={null}>
          <CityleagueRelatedSection
            event={event}
            labArchetypes={labArchetypeLinks(
              cityleagueResult.results.map((result) => result.deck_code),
              deckArchetypes,
            )}
          />
        </Suspense>
      }
    />
  );
}

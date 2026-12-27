import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Card, CardBody, CardHeader, Chip } from "@heroui/react";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import ChampionsleagueLeagueHints from "@app/components/organisms/Championsleague/ChampionsleagueLeagueHints";
import ChampionsleagueLeagueList, {
  ChampionsleagueLeagueListItem,
} from "@app/components/organisms/Championsleague/ChampionsleagueLeagueList";
import ChampionsleagueRelatedSection from "@app/components/organisms/Championsleague/ChampionsleagueRelatedSection";
import { formatChampionsleagueWinner } from "@app/components/organisms/Championsleague/ChampionsleagueResultByLeague";
import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";

import { ChampionsleagueEventResultType } from "@app/types/championsleague_result";
import { DeckSummaryType } from "@app/types/deckcard";

import {
  championsleagueLeagueTitle,
  getChampionsleagueResultsByScheduleId,
  getChampionsleagueScheduleById,
  getOfficialEventsByIds,
  groupEventsByLeagueType,
} from "@app/utils/championsleague";
import { formatTermRange } from "@app/utils/cityleague";
import { serializeJsonLd } from "@app/utils/breadcrumb";
import { getChampionsleagueDeckArchetypes } from "@app/utils/championsleagueArchetypeServer";
import {
  championsleagueDescription,
  championsleagueHeadlineWinner,
} from "@app/utils/championsleagueDescriptionServer";
import {
  championsleagueScheduleTitle,
  championsleagueSocialTitle,
} from "@app/utils/championsleagueTitle";
import { getDeckSummaries } from "@app/utils/deckSummaryServer";
import { OG_SIZE, renderChampionsleagueOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";
import { buildEventJsonLd, isHostedByPokemon, POKEMON_ORGANIZER } from "@app/utils/eventJsonLd";
import { toJSTDateString } from "@app/utils/date";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

// 本文と generateMetadata で同じ取得をするため、まとめて引く小さなヘルパー。
// 同じ URL・オプションの fetch なので、同じ描画の中では1回しか取りに行かない(メモ化)。
async function getPageData(id: string) {
  const [schedule, championsleagueResult] = await Promise.all([
    getChampionsleagueScheduleById(id),
    getChampionsleagueResultsByScheduleId(id),
  ]);

  return { schedule, championsleagueResult };
}

// 一覧に添える優勝デッキの要約。区分ごとの優勝1名ぶんしか引かないので、
// 区分ページ(16名)と違って取得は数件で済む。
async function getWinnerDeckSummaries(
  eventResults: ChampionsleagueEventResultType[],
): Promise<Record<string, DeckSummaryType>> {
  return getDeckSummaries(
    eventResults
      .map(
        (eventResult) =>
          eventResult.results.find((result) => result.rank === 1)?.deck_code ?? "",
      )
      .filter((code) => code !== ""),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;

  const { schedule, championsleagueResult } = await getPageData(id);

  if (!schedule) {
    return { title: "大型大会の結果" };
  }

  const eventResults = championsleagueResult?.event_results ?? [];
  // 優勝デッキの種類(デッキ分類)は環境が要るので、公式イベント情報を先に引く。
  // 本文も同じ取得をするため、同じ描画の中では1回しか取りに行かない
  const [deckSummaries, officialEvents] = await Promise.all([
    getWinnerDeckSummaries(eventResults),
    getOfficialEventsByIds(eventResults.map((eventResult) => eventResult.official_event_id)),
  ]);
  const deckArchetypes = await getChampionsleagueDeckArchetypes(
    schedule.id,
    eventResults,
    officialEvents,
    { winnersOnly: true },
  );

  const leagueGroups = groupEventsByLeagueType(eventResults);
  // 優勝デッキは説明文のために引いたもので、題名のために待ち時間は増えない
  const title = championsleagueScheduleTitle(
    schedule.title,
    championsleagueHeadlineWinner(leagueGroups, deckSummaries, deckArchetypes),
  );
  const description = championsleagueDescription(
    schedule,
    leagueGroups,
    deckSummaries,
    deckArchetypes,
  );
  const path = `/cityleague_results/championsleagues/${schedule.id}`;

  const ogImageUrl = ogImageUrlFor(`championsleague_results/${schedule.id}`, () =>
    renderChampionsleagueOgImage(schedule),
  );

  // SNS のカードの題名は以前の形のまま(優勝デッキ名を足すのはタブ・検索結果の題名だけ)
  const socialTitle = championsleagueSocialTitle(schedule.title);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      url: path,
      type: "article",
      title: socialTitle,
      description,
      locale: "ja_JP",
      siteName: "バトレコ",
      images: ogImageUrl ? [{ url: ogImageUrl, ...OG_SIZE, alt: socialTitle }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      site: "@vsrecorder_mobi",
      title: socialTitle,
      description,
      images: ogImageUrl ? [ogImageUrl] : undefined,
    },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;

  const { schedule, championsleagueResult } = await getPageData(id);

  if (!schedule || !championsleagueResult) {
    notFound();
  }

  const eventResults = championsleagueResult.event_results;
  // 1日目/2日目が別イベントの区分があるため、行はイベントではなく区分ごとに作る。
  const leagueGroups = groupEventsByLeagueType(eventResults);

  const [deckSummaries, officialEvents] = await Promise.all([
    getWinnerDeckSummaries(eventResults),
    getOfficialEventsByIds(
      eventResults.map((eventResult) => eventResult.official_event_id),
    ),
  ]);
  // 区分ごとの優勝デッキの種類(バトラボのデッキ分類。2027 シーズン以降の大会だけ)
  const deckArchetypes = await getChampionsleagueDeckArchetypes(
    schedule.id,
    eventResults,
    officialEvents,
    { winnersOnly: true },
  );

  const scheduleTitle = schedule.title.trim();
  const resultCount = eventResults.reduce(
    (total, eventResult) => total + eventResult.results.length,
    0,
  );
  const venueEvent = eventResults
    .map((eventResult) => officialEvents[eventResult.official_event_id])
    .find((event) => !!event?.venue);
  const hostedByPokemon = isHostedByPokemon(
    eventResults.map((eventResult) => officialEvents[eventResult.official_event_id]),
  );

  const items: ChampionsleagueLeagueListItem[] = leagueGroups.map((group) => {
    const leagueTitle = championsleagueLeagueTitle(group.leagueType);

    return {
      href: `/cityleague_results/championsleagues/${schedule.id}/${group.slug}`,
      title: leagueTitle ? `${leagueTitle}リーグ` : "結果",
      days: group.events.map((eventResult) => {
        const winner = eventResult.results.find((result) => result.rank === 1);

        return {
          officialEventId: eventResult.official_event_id,
          date: eventResult.date,
          resultCount: eventResult.results.length,
          winner: winner
            ? formatChampionsleagueWinner(winner, deckSummaries, deckArchetypes)
            : undefined,
        };
      }),
    };
  });

  const description = championsleagueDescription(schedule, leagueGroups, deckSummaries, deckArchetypes);

  const domain = process.env.VSRECORDER_DOMAIN;
  const pageUrl = `https://${domain}/cityleague_results/championsleagues/${schedule.id}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      buildEventJsonLd({
        name: scheduleTitle,
        description,
        // 会期(1〜3日)は日付だけで渡す。区分ごとに開始時刻が違うので、大会全体の時刻は書かない
        startDate: toJSTDateString(schedule.from_date),
        endDate: toJSTDateString(schedule.to_date),
        url: pageUrl,
        // メタデータ(og:image)と同じ画像
        image: ogImageUrlFor(`championsleague_results/${schedule.id}`, () =>
          renderChampionsleagueOgImage(schedule),
        ),
        place: venueEvent && { name: venueEvent.venue, streetAddress: venueEvent.address },
        // 公式イベントのデータで主催が店舗 0 番(株式会社ポケモン)になっている大会だけ、主催者を書く
        organizer: hostedByPokemon ? POKEMON_ORGANIZER : undefined,
      }),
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
          {
            "@type": "ListItem",
            position: 3,
            name: "大型大会の結果",
            item: `https://${domain}/cityleague_results/championsleagues`,
          },
          {
            "@type": "ListItem",
            position: 4,
            name: scheduleTitle,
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

      {/* 個別の結果などへ進んで戻ったとき、元の位置で見せる */}
      <ReturnPositionArea>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
          <CityleagueHubHeader
            backHref="/cityleague_results/championsleagues"
            backLabel="大型大会の結果一覧"
            eyebrow="CHAMPIONS LEAGUE"
            title={scheduleTitle}
            subtitle={formatTermRange(schedule)}
            count={items.length}
            countLabel="結果が登録されたリーグ区分"
          />

          <Card className="w-full">
            <CardHeader className="flex-col items-start gap-2 px-3 py-3">
              {venueEvent?.venue && (
                <Chip size="sm" radius="md" variant="bordered">
                  <small className="font-bold">{venueEvent.venue}</small>
                </Chip>
              )}
            </CardHeader>
            <CardBody className="gap-2 px-3 pt-0 pb-3">
              <p className="text-tiny leading-relaxed text-default-500">{description}</p>
              <p className="text-tiny text-default-400">入賞 {resultCount}名</p>
            </CardBody>
          </Card>

          <ChampionsleagueLeagueList items={items} />
          {/* 押した先の区分ページの骨格へ、会場・要約文・入賞の人数などを引き継ぐ */}
          <ChampionsleagueLeagueHints schedule={schedule} />

          <ChampionsleagueRelatedSection schedule={schedule} />
        </div>
      </ReturnPositionArea>
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ReturnPositionArea from "@app/components/molecules/ReturnPositionArea";
import CityleagueHubShareButtons from "@app/components/molecules/CityleagueHubShareButtons";
import CitationNote from "@app/components/organisms/Citation/CitationNote";
import CityleagueEventLinkList from "@app/components/organisms/Cityleague/CityleagueEventLinkList";
import CityleagueHubHeader from "@app/components/organisms/Cityleague/CityleagueHubHeader";
import CityleagueHubPager from "@app/components/organisms/Cityleague/CityleagueHubPager";
import CityleagueLabLink from "@app/components/organisms/Cityleague/CityleagueLabLink";
import EnvironmentTitleLine from "@app/components/organisms/Cityleague/EnvironmentTitleLine";

import { buildBreadcrumbJsonLd, JsonLd } from "@app/utils/breadcrumb";
import {
  CityleagueTerm,
  formatTermRange,
  getCityleagueEventsInTerm,
  getEnvironments,
  toTermKey,
} from "@app/utils/cityleague";
import { getAdjacentCityleagueTerms } from "@app/utils/cityleagueAdjacentServer";
import { getCityleagueDateHints } from "@app/utils/cityleagueSkeletonHintServer";
import { getCityleagueWinnersInTerm, termWinnerDecksSentence } from "@app/utils/cityleagueWinner";
import { OG_SIZE, renderCityleagueTermOgImage } from "@app/utils/ogImage";
import { ogImageUrlFor } from "@app/utils/ogStorage";
import { isVslabEnvironment, vslabEnvironmentPageUrl } from "@app/utils/vslabPages";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

async function findEnvironment(id: string): Promise<CityleagueTerm | undefined> {
  const environments = await getEnvironments();

  return environments.find((environment) => environment.id === id);
}

// 見出しは「の」の後ろで改行して見せる(CityleagueHubHeader の titleLines)。
// 1行のタイトル(<title>・OGP)は各行をつないだもの
function buildTitleLines(environment: CityleagueTerm): string[] {
  return [`『${environment.title}』環境の`, "シティリーグ入賞デッキ一覧"];
}

function buildTitle(environment: CityleagueTerm): string {
  return buildTitleLines(environment).join("");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;

  const environment = await findEnvironment(id);

  if (!environment) {
    return { title: "シティリーグ結果" };
  }

  const title = buildTitle(environment);
  // 優勝の多いデッキを説明文にも入れる(本文と同じ取得なので、同じ描画の中では1回しか取りに行かない)
  const { decks } = await getCityleagueWinnersInTerm(environment.from_date, environment.to_date);
  const description = `『${environment.title}』環境（${formatTermRange(environment)}）に開催されたシティリーグの結果一覧です。${termWinnerDecksSentence(decks)}この環境で勝ち残ったデッキの傾向を、優勝からベスト16までのデッキコードで確認できます。`;
  const path = `/cityleague_results/environments/${environment.id}`;

  const ogImageUrl = ogImageUrlFor(
    `cityleague_results/environments/${environment.id}-${toTermKey(environment)}`,
    () => renderCityleagueTermOgImage(`『${environment.title}』環境`, environment),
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

  const environment = await findEnvironment(id);

  if (!environment) {
    notFound();
  }

  // 各行に添える優勝者。大会の一覧を待たずに取り始める
  const winnersPromise = getCityleagueWinnersInTerm(environment.from_date, environment.to_date);

  const events = await getCityleagueEventsInTerm(
    environment.from_date,
    environment.to_date,
  );

  const [dateHints, adjacent, winners] = await Promise.all([
    getCityleagueDateHints(events),
    getAdjacentCityleagueTerms("environments", environment.id),
    winnersPromise,
  ]);

  const jsonLd = buildBreadcrumbJsonLd([
    { name: "バトレコ", path: "/" },
    { name: "シティリーグ結果", path: "/cityleague_results" },
    { name: "環境から探す", path: "/cityleague_results/environments" },
    {
      name: `『${environment.title}』環境`,
      path: `/cityleague_results/environments/${environment.id}`,
    },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />

      {/* 個別の結果などへ進んで戻ったとき、元の位置で見せる */}
      <ReturnPositionArea>
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-3 pt-4 pb-8">
          <CityleagueHubHeader
            backHref="/cityleague_results/environments"
            backLabel="環境から探す"
            eyebrow="ENVIRONMENT"
            title={buildTitle(environment)}
            // 1行目は環境名が長いと折り返すので、切れ目を選んだ要素で渡す(EnvironmentTitleLine)
            titleLines={[
              <EnvironmentTitleLine key="environment" title={environment.title} />,
              buildTitleLines(environment)[1],
            ]}
            subtitle={formatTermRange(environment)}
            count={events.length}
            actions={
              <CityleagueHubShareButtons
                path={`/cityleague_results/environments/${environment.id}`}
                title={buildTitle(environment)}
                utmCampaign="cityleague_environment"
              />
            }
          />

          <CityleagueEventLinkList
            events={events}
            winners={winners.byEventId}
            dateHints={dateHints}
          />

          {/* 前の環境・次の環境へ。索引へ戻らずに続けて見られるようにする */}
          <CityleagueHubPager axis="環境" {...adjacent} />

          {/*
            同じ環境のバトラボのページ(デッキシェア・Tier)。こちらは環境の大会を並べ、種類ごとに
            数えた集計は向こうにある。バトラボが扱う環境(『30th CELEBRATION』以降)で、結果が
            1 件でもあるときだけ出す(発売前の環境は、バトラボの索引にまだ無い)。
          */}
          {isVslabEnvironment(environment) && events.length > 0 && (
            <CityleagueLabLink
              href={vslabEnvironmentPageUrl(environment.id)}
              label={`環境『${environment.title}』のデッキシェア・Tierをバトラボで見る`}
            />
          )}

          {/* 記事や動画で引用する人へ: コピーできる出典の一行と、引用の条件へのリンク */}
          <CitationNote path={`/cityleague_results/environments/${environment.id}`} title={buildTitle(environment)} placement="cityleague_environment" />
        </div>
      </ReturnPositionArea>
    </>
  );
}

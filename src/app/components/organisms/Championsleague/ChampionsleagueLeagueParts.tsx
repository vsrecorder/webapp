import { Card, CardBody, CardHeader, Chip, Link as HeroLink } from "@heroui/react";

import { LuLayers, LuUsers } from "react-icons/lu";

import {
  ChampionsleagueLeagueEventView,
  ChampionsleagueLeagueView,
} from "@app/utils/championsleagueLeagueSkeletonHint";
import { RankSection } from "@app/utils/cityleagueRank";

/*
 * 大型大会の区分ページの、入賞カード以外の部品。実体(ChampionsleagueResultByLeague)と
 * 骨格(ChampionsleagueLeagueSkeleton)で共有し、文や余白を変えても両方が同じ形のままになるようにする。
 *
 * skeleton を付けると、見出しを見出し要素にしない(実体に差し替わる前後で二重にならないように)。
 */

type HeaderProps = {
  view: ChampionsleagueLeagueView;
  skeleton?: boolean;
};

// 大会名＋リーグ区分・会期・会場・入賞の人数・要約文
export function ChampionsleagueLeagueHeaderCard({ view, skeleton = false }: HeaderProps) {
  const Heading = skeleton ? "div" : "h1";

  return (
    <Card className="w-full">
      <CardHeader className="flex-col items-start gap-2 bg-linear-to-br from-indigo-500/10 to-pink-500/10 px-3 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-bold text-tiny text-primary">CHAMPIONS LEAGUE</span>
          {/* h1 は大会名＋リーグ区分。区分ごとにページが分かれるため、
              見出しだけでどの区分の結果かが分かるようにする。 */}
          <Heading className="flex flex-col gap-0.5">
            <span className="font-bold text-tiny text-default-400">{view.scheduleTitle}</span>
            {/* 見出しの文字列として読んだとき大会名と区分が繋がらないよう空白を挟む(flex では描画されない) */}{" "}
            <span className="pt-0.5 font-bold text-medium leading-snug">{view.leagueName}</span>
          </Heading>
          <div className="font-bold text-tiny text-default-500">{view.term}</div>
        </div>

        {view.venue && (
          <div className="flex flex-wrap items-start gap-1">
            <Chip size="sm" radius="md" variant="bordered">
              <small className="font-bold">{view.venue}</small>
            </Chip>
          </div>
        )}
      </CardHeader>

      <CardBody className="gap-2 px-3 py-2.5">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-default-500">
            <LuUsers className="shrink-0 text-small" />
            <span className="font-bold text-tiny">入賞 {view.resultCount}名</span>
          </div>
          <div className="flex items-center gap-1.5 text-default-500">
            <LuLayers className="shrink-0 text-small" />
            <span className="font-bold text-tiny">デッキコード {view.deckCodeCount}件</span>
          </div>
        </div>

        <p className="text-tiny leading-relaxed text-default-500">{view.summary}</p>
      </CardBody>
    </Card>
  );
}

type EventHeadingProps = {
  event: ChampionsleagueLeagueEventView;
  // 同じ区分に大会が複数あるか。境目に気づけるよう、塗りの帯にする
  emphasized: boolean;
  // 公式サイトの結果ページ。骨格では渡さない
  resultUrl?: string;
  skeleton?: boolean;
};

/*
 * 大会の見出し(開催日と公式サイトへの導線)。Day1/Day2 に分かれた区分では、どちらの大会かも
 * ここで分かるようにする。そのとき見出しが入賞カードと同じ白いカードだと、16枚並んだカードに
 * 埋もれて境目に気づけないので、塗りの帯にする(順位の枠色に無い色)。
 * 文字の大きさを変えても行の高さは変えない。
 * クラスは HeroUI の cn で繋がない(text-tiny と text-white/90 を同じ種類とみなして
 * text-tiny を落とし、文字が大きくなる)。
 */
export function ChampionsleagueEventHeadingCard({
  event,
  emphasized,
  resultUrl,
  skeleton = false,
}: EventHeadingProps) {
  const Heading = skeleton ? "div" : "h2";

  return (
    <Card shadow="sm" className={`w-full ${emphasized ? "bg-indigo-600 text-white" : ""}`}>
      <CardBody className="gap-1 px-3 py-2.5">
        <Heading
          className={`font-bold ${emphasized ? "text-medium leading-5" : "text-small leading-snug"}`}
        >
          {event.heading}
        </Heading>
        <div className={`text-tiny ${emphasized ? "text-white/90" : "text-default-500"}`}>
          {event.dateText} / 入賞 {event.ranks.length}名
        </div>
        <HeroLink
          isExternal
          showAnchorIcon
          underline="always"
          href={resultUrl}
          className={`w-fit text-tiny ${emphasized ? "text-white" : ""}`}
        >
          公式サイトの結果ページを見る
        </HeroLink>
      </CardBody>
    </Card>
  );
}

type RankHeadingProps = {
  section: RankSection<unknown>;
  // 見出しの帯が画面の外にあっても、どの大会の順位かが分かるようにする
  eventLabel: string | null;
  skeleton?: boolean;
};

// 順位ごとの節の見出し
export function ChampionsleagueRankHeading({
  section,
  eventLabel,
  skeleton = false,
}: RankHeadingProps) {
  const Heading = skeleton ? "div" : "h3";

  return (
    <div className="flex items-center gap-2 px-0.5">
      <span className={`h-4 w-1 shrink-0 rounded-full ${section.accent}`} />
      <Heading className="font-bold text-small">{section.label}</Heading>
      <span className="text-tiny text-default-400">{section.results.length}名</span>
      {eventLabel && (
        <span className="ml-auto truncate rounded-full bg-indigo-600 px-2 py-0.5 font-bold text-[0.6875rem] leading-4 text-white">
          {eventLabel}
        </span>
      )}
    </div>
  );
}

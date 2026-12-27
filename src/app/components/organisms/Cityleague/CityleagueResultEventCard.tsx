import { Card, CardBody, CardHeader } from "@heroui/react";
import { Link as HeroLink } from "@heroui/react";

import { LuLayers, LuUsers } from "react-icons/lu";

import ChipSkeleton from "@app/components/atoms/ChipSkeleton";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import CityleagueInfoChip from "@app/components/organisms/Cityleague/CityleagueInfoChip";
import CityleagueLogo from "@app/components/organisms/Cityleague/CityleagueLogo";

import { buildRankSections } from "@app/utils/cityleagueRank";
import {
  CityleagueDetailEntry,
  CityleagueDetailEvent,
  cityleagueResultSummary,
  countDeckCodes,
  findWinner,
} from "@app/utils/cityleagueResultDetail";

type Props = {
  event: CityleagueDetailEvent;
  results: CityleagueDetailEntry[];
  // デッキの呼び名。呼びようのないデッキは空文字
  deckNameOf: (deckCode: string) => string;
  // 公式サイトの結果ページ。骨格では渡さない
  officialResultUrl?: string;
  /*
   * 骨格として出すときに渡す。上の値のうち、本当の値が分かっているものを示す。
   * 分かっていないもの(代わりの文字が入っている)は、文字を見せずに棒にする。
   */
  skeleton?: {
    event: boolean;
    results: boolean;
    deckName: (deckCode: string) => boolean;
  };
};

// 本当の値が分かっていなければ、同じ長さの棒にする
function Known({ known, children }: { known: boolean; children: React.ReactNode }) {
  return known ? children : <TextSkeleton>{children}</TextSkeleton>;
}

/*
 * シティリーグ個別ページの情報カード(大会名・店舗名・開催日・要約文・順位ごとのデッキ)。
 *
 * 骨格(CityleagueResultDetailSkeleton)も同じ部品で描く。店舗名・要約文・順位ごとのデッキは
 * 長さと画面の幅で行数が変わり、カードの高さが 200px 以上違ってくるので、骨格の高さを
 * 決め打ちにすると必ずどこかの幅・大会でずれる。
 */
export default function CityleagueResultEventCard({
  event,
  results,
  deckNameOf,
  officialResultUrl,
  skeleton,
}: Props) {
  const knowsEvent = skeleton?.event ?? true;
  const knowsResults = skeleton?.results ?? true;
  const knowsDeckName = (deckCode: string) => skeleton?.deckName(deckCode) ?? true;

  const winner = findWinner(results);
  const knowsSummary =
    knowsEvent && knowsResults && (!winner || knowsDeckName(winner.deck_code));

  // 順位ごとのデッキ。検索結果から来た人が最初に知りたい「何のデッキが勝ったか」を
  // 冒頭で答える。名前が取れなかったデッキは省き、1つも無い順位は行ごと出さない。
  const deckOverview = buildRankSections(results)
    .map((section) => ({
      label: section.label,
      decks: section.results
        .map((result) => deckNameOf(result.deck_code))
        .filter((text) => text !== ""),
      known: section.results.every((result) => knowsDeckName(result.deck_code)),
    }))
    .filter(({ decks }) => decks.length > 0);

  // 見出しは骨格と実体で二重にならないよう、骨格では見出し要素にしない
  const Heading = skeleton ? "div" : "h1";

  const chips = [
    `${event.league_title}リーグ`,
    event.prefecture_name,
    `『${event.environment_title}』`,
  ].map((text, index) => {
    const chip = <CityleagueInfoChip key={index}>{text}</CityleagueInfoChip>;
    return knowsEvent ? chip : <ChipSkeleton key={index}>{chip}</ChipSkeleton>;
  });

  return (
    <Card className="w-full">
      <CardHeader className="flex-col items-start gap-2 bg-linear-to-br from-indigo-500/10 to-pink-500/10 px-3 py-3">
        {/* 両端配置 */}
        <div className="flex w-full items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {/*
              h1 は大会名＋店舗名＋開催日。店舗名だけでは「どの大会の結果か」が見出しに載らない。
              開催日も入れるのは、同じ店舗が 1 シーズンに何度も開くため(日付が見出しの外にあると、
              同じ店舗の回はどれも同じ見出しになる)。3 行の並びと字の大きさは、日付が外にあったときと同じ
            */}
            <Heading className="flex flex-col gap-0.5">
              <span className="font-bold text-tiny text-default-400">
                <Known known={knowsEvent}>{event.title}</Known>
              </span>
              {/* 見出しの文字列として読んだとき、行どうしが繋がらないよう空白を挟む(flex では描画されない) */}{" "}
              <span className="pt-0.5 font-bold text-medium leading-snug">
                <Known known={knowsEvent}>{event.shop_name}</Known>
              </span>{" "}
              <span className="font-bold text-tiny text-default-500">
                <Known known={knowsEvent}>{event.dateText}</Known>
              </span>
            </Heading>
          </div>

          <HeroLink isExternal href={officialResultUrl} className="shrink-0">
            <CityleagueLogo alt="公式サイトの結果ページ" />
          </HeroLink>
        </div>

        <div className="flex flex-wrap items-start gap-1">{chips}</div>
      </CardHeader>

      <CardBody className="gap-2 px-3 py-2.5">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-default-500">
            <LuUsers className="shrink-0 text-small" />
            <span className="font-bold text-tiny">
              入賞 <Known known={knowsResults}>{results.length}名</Known>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-default-500">
            <LuLayers className="shrink-0 text-small" />
            <span className="font-bold text-tiny">
              デッキコード <Known known={knowsResults}>{countDeckCodes(results)}件</Known>
            </span>
          </div>
        </div>

        <p className="text-tiny leading-relaxed text-default-500">
          <Known known={knowsSummary}>
            {cityleagueResultSummary(event, results, deckNameOf)}
          </Known>
        </p>

        {deckOverview.length > 0 && (
          <dl className="flex flex-col gap-0.5 rounded-lg bg-default-100 px-3 py-2 text-tiny">
            {deckOverview.map(({ label, decks, known }) => (
              <div key={label} className="flex gap-1.5">
                <dt className="shrink-0 font-bold text-default-600">{label}</dt>
                <dd className="text-default-500">
                  <Known known={known}>{decks.join(" / ")}</Known>
                </dd>
              </div>
            ))}
          </dl>
        )}

        <HeroLink
          isExternal
          showAnchorIcon
          underline="always"
          href={officialResultUrl}
          className="w-fit text-tiny"
        >
          公式サイトの結果ページを見る
        </HeroLink>
      </CardBody>
    </Card>
  );
}

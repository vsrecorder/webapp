"use client";

import { Fragment } from "react";

import { addToast } from "@heroui/react";

import ScrollUpFloating from "@app/components/atoms/Floating/ScrollUpFloating";
import CityleagueDeckCardTexts from "@app/components/organisms/Cityleague/CityleagueDeckCardTexts";
import CityleagueGuestSignUpCard from "@app/components/organisms/Cityleague/CityleagueGuestSignUpCard";
import CityleagueRankHeading from "@app/components/organisms/Cityleague/CityleagueRankHeading";
import CityleagueResultCard from "@app/components/organisms/Cityleague/CityleagueResultCard";
import CityleagueResultEventCard from "@app/components/organisms/Cityleague/CityleagueResultEventCard";
import CityleagueResultTopBar from "@app/components/organisms/Cityleague/CityleagueResultTopBar";

import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import { DeckSummaryType } from "@app/types/deckcard";
import { OfficialEventType } from "@app/types/official_event";

import { buildRankSections } from "@app/utils/cityleagueRank";
import { rankHeadingDeckName, toCityleagueDetailEvent } from "@app/utils/cityleagueResultDetail";
import {
  cityleagueResultPath,
  cityleagueResultXIntentUrl,
} from "@app/utils/cityleagueResultShare";
import { deckDisplayName, isDeckArchetypeSeason } from "@app/utils/deckArchetype";
import { safeExternalUrl } from "@app/utils/url";

type Props = {
  event: OfficialEventType;
  cityleagueResult: CityleagueResultType;
  // デッキコードごとのカード内訳の要約(サーバ側で取得済み)。無いデッキは画像とコードだけを出す。
  deckSummaries?: Record<string, DeckSummaryType>;
  // デッキコードごとの種類(バトラボのデッキ分類。サーバ側で取得済み)。無いデッキは種類の行を出さない。
  deckArchetypes?: DeckArchetypeMap;
  // 同じ月の他会場・各ハブへのリンク。サーバコンポーネントのまま受け取るため props で差し込む。
  relatedSection?: React.ReactNode;
};

// データはサーバコンポーネント側で取得済みのものを受け取る。
// ここで fetch しないことで、検索エンジンに結果本文が入ったHTMLが渡る。
export default function CityleagueResultByOfficialEventId({
  event,
  cityleagueResult,
  deckSummaries = {},
  deckArchetypes = {},
  relatedSection,
}: Props) {
  const sections = buildRankSections(cityleagueResult.results);
  // デッキの種類の行を出す大会か(分類は 2027 シーズン以降の大会にしか付かない)。
  // デッキコードが無い入賞にも同じ形の行を出し、カードの見た目を揃えるのに使う
  const withDeckArchetype = isDeckArchetypeSeason(cityleagueResult.cityleague_schedule_id);

  /*
   * デッキの呼び名。デッキ分類(バトラボ)の表示名を優先し、分類が無い(旧シーズン・索引に無い)か
   * 未分類のときは主なポケモンで呼ぶ(deckDisplayName)。入賞カードに出る種類と、冒頭の要約文・
   * 順位ごとの一覧の呼び名を揃えるため。
   */
  const deckNameOf = (deckCode: string) =>
    deckDisplayName(deckArchetypes[deckCode], deckSummaries[deckCode]);

  // このページのシェア。X へのポストと、URL のコピー
  const postToX = () => {
    window.open(
      cityleagueResultXIntentUrl(event, window.location.origin),
      "_blank",
      "noopener,noreferrer",
    );
  };

  const copyLink = async () => {
    const url = new URL(cityleagueResultPath(event.id), window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
      addToast({ title: "リンクをコピーしました", color: "success", timeout: 2000 });
    } catch {
      addToast({ title: "コピーに失敗しました", color: "danger", timeout: 3000 });
    }
  };

  return (
    // 上の余白(旧 pt-1)は先頭の固定バーの中身(pt-3 = 旧 pt-1 + py-2)が持つ
    <div className="flex flex-col gap-3 pb-3">
      <ScrollUpFloating />

      <CityleagueResultTopBar onPostToX={postToX} onCopyLink={() => void copyLink()} />

      <CityleagueResultEventCard
        event={toCityleagueDetailEvent(event)}
        results={cityleagueResult.results}
        deckNameOf={deckNameOf}
        officialResultUrl={safeExternalUrl(cityleagueResult.event_detail_result_url)}
      />

      {/* 順位ごとに区切ることで、同じ「ベスト16」ラベルが8枚並ぶ冗長さをなくす */}
      {sections.map((section, index) => (
        <Fragment key={section.key}>
          <section className="flex flex-col gap-2">
            <CityleagueRankHeading
              section={section}
              deckName={rankHeadingDeckName(section, deckNameOf)}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {section.results.map((result) => (
                <CityleagueResultCard
                  key={result.player_id}
                  result={result}
                  date={cityleagueResult.date}
                  showRankLabel={false}
                  deckSummary={deckSummaries[result.deck_code]}
                  deckArchetype={deckArchetypes[result.deck_code]}
                  withDeckArchetype={withDeckArchetype}
                />
              ))}
            </div>
          </section>
          {/* 未ログインの人への登録の案内。先頭の節(優勝)のすぐ下に 1 つだけ置く(骨格も同じ位置) */}
          {index === 0 && <CityleagueGuestSignUpCard />}
        </Fragment>
      ))}

      {/* カードリストを文字でも置く(畳んだ 1 行。理由は部品のコメント) */}
      <CityleagueDeckCardTexts
        results={cityleagueResult.results}
        deckSummaries={deckSummaries}
        deckNameOf={deckNameOf}
      />

      {relatedSection}
    </div>
  );
}

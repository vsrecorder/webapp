import { Fragment } from "react";

import CityleagueGuestSignUpCard from "@app/components/organisms/Cityleague/CityleagueGuestSignUpCard";
import CityleagueRankHeading from "@app/components/organisms/Cityleague/CityleagueRankHeading";
import CityleagueResultEventCard from "@app/components/organisms/Cityleague/CityleagueResultEventCard";
import CityleagueResultTopBar from "@app/components/organisms/Cityleague/CityleagueResultTopBar";
import CityleagueUpcomingEvent from "@app/components/organisms/Cityleague/CityleagueUpcomingEvent";
import CityleagueResultCardSkeleton from "@app/components/organisms/Cityleague/Skeleton/CityleagueResultCardSkeleton";

import { buildRankSections } from "@app/utils/cityleagueRank";
import {
  CityleagueDetailEntry,
  CityleagueDetailEvent,
  rankHeadingDeckName,
} from "@app/utils/cityleagueResultDetail";
import {
  CityleagueResultSkeletonHint,
  UNKNOWN_DECK_CODE,
} from "@app/utils/cityleagueResultSkeletonHint";

/*
 * 大会のことが何も分からないときの、代わりの中身。
 *
 * 文字は見せず(見えない形で敷く)、長さだけを使う。長さは実際の大会(2026-12 の33件)の
 * 行数の中央値に、幅320〜1280px のどれでも近くなるよう選んだ。読めない文字にしているのは、
 * HTML に別の大会の名前が載らないようにするため。
 */
const filler = (length: number) => "〇".repeat(length);

const UNKNOWN_EVENT: CityleagueDetailEvent = {
  title: "シティリーグ〇〇 シーズン〇",
  shop_name: filler(12),
  dateText: "〇〇〇年〇月〇日(〇)",
  league_title: "オープン",
  prefecture_name: "〇〇県",
  environment_title: filler(7),
};

// 分からないデッキの呼び名の長さ。入賞の順(優勝・準優勝・ベスト4…)に当てる
const UNKNOWN_DECK_NAME_LENGTHS = [13, 12, 12, 13, 12, 13, 12, 13, 13, 12, 13, 12, 13, 13, 13, 13];

/*
 * 入賞が分からないときの並び。今シーズンはオープンリーグの約98%が16名、シニア・ジュニアは
 * 8名が最も多い(残りは4名など)。URL から直接開いたときはリーグも分からないので、大半を占めるオープンに合わせる。
 */
function unknownResults(leagueTitle: string): CityleagueDetailEntry[] {
  const ranks = [1, 2, 3, 3, 5, 5, 5, 5];
  if (leagueTitle !== "シニア" && leagueTitle !== "ジュニア") ranks.push(...Array(8).fill(9));

  return ranks.map((rank) => ({ rank, player_name: filler(5), deck_code: UNKNOWN_DECK_CODE }));
}

type Props = {
  /*
   * 入賞カードにデッキの種類(バトラボのデッキ分類)の行を取るか。
   * 分類は 2027 シーズン以降の大会にしか付かない。page.tsx の fallback はイベントの
   * シーズンが分かっているので渡す。loading.tsx は大会 ID で見分ける。
   */
  withDeckArchetype?: boolean;
  // 大会について分かっていること。分からない項目は既定の形の棒で描く
  hint?: CityleagueResultSkeletonHint;
};

/*
 * シティリーグ結果(個別)の骨格。
 *
 * 実体(CityleagueResultByOfficialEventId)と部品を共有し、決まった文や見出しは実物のまま、
 * まだ分からない所だけを棒にする。押せるものを含むので、全体を inert にする。
 *
 * 2か所から使う。
 *   - loading.tsx: ルートの Suspense 境界(遷移してからサーバの描画が終わるまで)。
 *                  一覧から来たときは、一覧で分かっていたことを hint に渡す
 *   - page.tsx   : デッキのカード内訳を待つ間の fallback。大会と入賞は取得済み
 *
 * 結果がまだ載っていない大会(hint.upcoming)では、結果の形ではなく開催情報のページをそのまま出す
 * (中身は大会の情報だけで決まるので、待つものが無い)。
 */
export default function CityleagueResultDetailSkeleton({
  withDeckArchetype = false,
  hint = {},
}: Props) {
  if (hint.upcoming) return <CityleagueUpcomingEvent upcoming={hint.upcoming} skeleton />;

  const event = hint.event ?? UNKNOWN_EVENT;

  // 呼び名の分かっているデッキ。デッキコードの無い入賞は「呼び名が無い」と決まっている
  const known: Record<string, string> = { ...hint.deckNames, "": "" };

  // 分からないデッキには、入賞ごとに別のコードと、代わりの名前を割り当てる
  const fillers: Record<string, string> = {};
  const results = (hint.results ?? unknownResults(event.league_title)).map((result, index) => {
    if (known[result.deck_code] !== undefined) return result;

    const code = `${UNKNOWN_DECK_CODE}${index}`;
    fillers[code] = filler(UNKNOWN_DECK_NAME_LENGTHS[index % UNKNOWN_DECK_NAME_LENGTHS.length]);
    return { ...result, deck_code: code };
  });

  return (
    // 上の余白(旧 pt-1)は実体と同じく先頭の固定バーの中身が持つ。
    // data-nosnippet: 寸法合わせの伏せ字(「シティリーグ〇〇 シーズン〇…」)が HTML の先頭に文字として載る。
    // 実体はこのあとに流れてきて差し替わるが、検索結果の説明文に伏せ字を拾わせないための保険。
    <div className="flex flex-col gap-3 pb-3" inert data-nosnippet>
      <CityleagueResultTopBar />

      <CityleagueResultEventCard
        event={event}
        results={results}
        deckNameOf={(deckCode) => known[deckCode] ?? fillers[deckCode]}
        skeleton={{
          event: !!hint.event,
          results: !!hint.results,
          deckName: (deckCode) => known[deckCode] !== undefined,
        }}
      />

      {/* 順位ごとのセクション */}
      {buildRankSections(results).map((section, sectionIndex) => (
        <Fragment key={section.key}>
          <section className="flex flex-col gap-2">
            {/* 優勝の節の見出しにはデッキの呼び名が続く。分かっていればそのまま、まだなら棒にする */}
            <CityleagueRankHeading
              section={section}
              deckName={rankHeadingDeckName(
                section,
                (deckCode) => known[deckCode] ?? fillers[deckCode],
              )}
              skeleton
              countUnknown={!hint.results}
              deckNameUnknown={section.results.some((result) => known[result.deck_code] === undefined)}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {section.results.map((result, index) => (
                <CityleagueResultCardSkeleton
                  key={index}
                  showRankLabel={false}
                  withDeckArchetype={withDeckArchetype}
                  rank={result.rank}
                />
              ))}
            </div>
          </section>
          {/* 未ログインの人への登録の案内。中身は大会によらないので、実体と同じ部品をそのまま置く */}
          {sectionIndex === 0 && <CityleagueGuestSignUpCard />}
        </Fragment>
      ))}
    </div>
  );
}

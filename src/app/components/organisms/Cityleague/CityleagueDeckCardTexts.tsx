import { LuChevronDown } from "react-icons/lu";

import { cityleagueRankLabel } from "@app/utils/cityleagueRank";

import { ResultCardEntry } from "@app/types/cityleague_result";
import { DeckSummaryType } from "@app/types/deckcard";

type Props = {
  // 入賞(順位順)。デッキコードの無い入賞・内訳を取れなかったデッキは飛ばす
  results: ResultCardEntry[];
  deckSummaries: Record<string, DeckSummaryType>;
  // デッキの呼び名(入賞カード・見出しと同じもの)。分からなければ空文字
  deckNameOf: (deckCode: string) => string;
};

/*
 * 入賞デッキのカードリストを、文字で並べる節(個別の大会ページの、入賞カードの下)。
 *
 * カードリストは入賞カードを押して開く詳細(モーダル)の中にしか無く、サーバが返す HTML の本文には
 * カード名が 1 つも無かった(2026-12-27 に本番の HTML で確認。内訳そのものは、デッキの呼び名を
 * 作るためにサーバで取得済み)。カード名で探す人(「◯◯ 採用 シティリーグ」)にも、検索エンジンにも
 * このページが何のカードの話かが伝わらない。
 *
 * 畳んだ状態(1 行)で置き、開くと全デッキぶんが出る。畳んでいても中身は HTML にある
 * (Chrome はページ内検索でカード名を引くと、採用しているデッキの所で自動で開く)。
 * 入賞カードの見た目・高さは変えない。読み込み中の形は、この節と下の関連リンクを持たない。
 */
export default function CityleagueDeckCardTexts({ results, deckSummaries, deckNameOf }: Props) {
  const decks = results.flatMap((result) => {
    const summary = result.deck_code ? deckSummaries[result.deck_code] : undefined;
    return summary && summary.groups.length > 0 ? [{ result, summary }] : [];
  });

  if (decks.length === 0) return null;

  return (
    <section className="pt-3">
      <details className="group overflow-hidden rounded-2xl border border-default-100 bg-content1">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 [&::-webkit-details-marker]:hidden">
          <h2 className="font-bold text-small text-default-700">
            入賞デッキのカードリスト
            <span className="ml-1.5 font-medium text-tiny text-default-400">
              {decks.length}デッキ
            </span>
          </h2>
          <LuChevronDown
            aria-hidden
            className="h-4 w-4 shrink-0 text-default-400 transition-transform group-open:rotate-180"
          />
        </summary>

        <div className="flex flex-col divide-y divide-default-100 border-t border-default-100">
          {decks.map(({ result, summary }) => {
            const deckName = deckNameOf(result.deck_code);

            return (
              <div key={result.player_id} className="flex flex-col gap-1 px-3 py-2.5">
                <h3 className="font-bold text-tiny text-default-700">
                  {cityleagueRankLabel(result.rank, false)} {result.player_name}選手
                  {deckName && `（${deckName}）`}
                </h3>

                {summary.groups.map((group) => (
                  <p key={group.label} className="text-tiny leading-relaxed text-default-500">
                    <span className="font-bold text-default-600">
                      {group.label} {group.count}枚
                    </span>
                    ：{group.cards.map((card) => `${card.name} ${card.count}`).join("、")}
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
}

import { CityleagueResultType } from "@app/types/cityleague_result";
import { DeckArchetypeMap, DeckArchetypeType } from "@app/types/deck_archetype";

// 開催日ごとのシティリーグ入賞デッキ一覧(/cityleague_results/dates/[date])の OGP 画像に載せる
// 「その日の優勝デッキ」の集計。シェアの文言と URL は cityleagueHubShare.ts。

export type DateWinnerDeck = {
  // 主デッキ名(型は束ねる。例「ドラパルトex」)
  name: string;
  // 主デッキの 1 体目のスプライト(図鑑 ID)。型ごとに 2 体目が違うので 1 体目だけを使う
  spriteId?: string;
  // その日に優勝した回数
  wins: number;
};

/*
 * その日の優勝デッキを主デッキ(型は束ねる)ごとに数え、多い順に並べる。OGP 画像に載せる。
 *
 * 型まで分けると 1 回ずつに散って「何が勝ったか」が見えにくいので、主デッキでまとめる。
 * 分類が無いデッキ(旧シーズン・vslab の索引に無い)と未分類は数えない。
 * 同数は名前順にして、描き直しても並びが変わらないようにする。
 */
export function summarizeDateWinners(
  winnerArchetypes: (DeckArchetypeType | undefined)[],
  limit: number,
): DateWinnerDeck[] {
  const byName = new Map<string, DateWinnerDeck>();

  for (const archetype of winnerArchetypes) {
    const name = archetype?.archetypeName;
    if (!archetype?.label || !name) continue;

    const found = byName.get(name);
    if (found) {
      found.wins += 1;
    } else {
      byName.set(name, { name, spriteId: archetype.sprites[0], wins: 1 });
    }
  }

  return [...byName.values()]
    .sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name, "ja"))
    .slice(0, limit);
}

/*
 * その日の結果(開催日ページが並べるもの)から、優勝デッキを主デッキごとに数える。全件を多い順に返す。
 *
 * 開催日ページの見出しの下の 1 行と、説明文(検索結果に出る文)に使う。ページは結果と分類を
 * もう取っているので、ここでは数えるだけ(OGP 画像用の getDateWinnerDecks のように取りに行かない)。
 */
export function dateWinnersOfResults(
  results: CityleagueResultType[],
  deckArchetypes: DeckArchetypeMap,
): DateWinnerDeck[] {
  const winnerArchetypes = results.flatMap((result) => {
    const winner = result.results.find((entry) => entry.rank === 1);
    return winner?.deck_code ? [deckArchetypes[winner.deck_code]] : [];
  });

  return summarizeDateWinners(winnerArchetypes, Infinity);
}

// 見出しの下の 1 行に出す内訳。「ドラパルトex 4件、メガルカリオZex 3件」
export function dateWinnersLine(winners: DateWinnerDeck[]): string {
  return winners.map(({ name, wins }) => `${name} ${wins}件`).join("、");
}

// 説明文に並べる優勝デッキの数
const DESCRIPTION_WINNER_LIMIT = 3;

/*
 * 説明文に入れる 1 文。「優勝デッキはドラパルトex（4件）、メガルカリオZex（3件）など。」
 * 並べきれないときだけ「など」を付ける。優勝デッキが分からない日は空文字。
 */
export function dateWinnersSentence(winners: DateWinnerDeck[]): string {
  if (winners.length === 0) return "";

  const listed = winners
    .slice(0, DESCRIPTION_WINNER_LIMIT)
    .map(({ name, wins }) => `${name}（${wins}件）`)
    .join("、");

  return `優勝デッキは${listed}${winners.length > DESCRIPTION_WINNER_LIMIT ? "など" : ""}。`;
}

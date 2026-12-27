import { weekRangeLabel } from "@app/utils/week";

import { WeeklyDeckUsageItemType, WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";

/*
 * 対戦環境分析(/deck_meta)の題名・説明文(検索結果とタブに出る文)。
 *
 * 以前はどの週でも「対戦環境分析（週次デッキ使用率）」と 46 字の説明の固定で、探す人の語
 * (ポケカ・環境・ランキング)も、その週に何が使われたかも入っていなかった
 * (2026-11-29〜12-27 の検索からの着地は 4 件)。ランキングが HTML に載るようになったので、
 * 題名と説明も中身(週と上位のデッキ)に合わせる。
 */

// 集計を取れなかったとき・推移のタブで使う説明文
export const DECK_META_DESCRIPTION =
  "バトレコの対戦記録から集計した、週ごとのポケモンカード対戦環境のデッキ使用率です（β機能）。";

// 説明文に並べる上位の数
const TOP_DECK_COUNT = 3;

// "ポケカ環境のデッキ使用率ランキング（12/14〜12/20の週）"
export function deckMetaRankingTitle(week: string): string {
  return `ポケカ環境のデッキ使用率ランキング（${weekRangeLabel(week)}の週）`;
}

/*
 * 行の呼び名。ランキングの行はスプライトだけでデッキを表すので、ポケモン名を「・」でつなぐ
 * (1体目でまとめた集計なら1体ぶん)。名前の分からないスプライトが混ざる行は null
 * (ID を文に出さない)。
 */
function deckLabel(deck: WeeklyDeckUsageItemType): string | null {
  const names = (deck.pokemon_sprites ?? []).map((sprite) => sprite.name);
  if (names.length === 0 || names.some((name) => !name)) return null;

  return names.join("・");
}

export type DeckMetaTopDeck = { rank: number; name: string; usageRate: number };

/*
 * 上位のデッキ(順位・呼び名・使用率)。「その他」(指紋が空)は順位を持たないので除く。
 * 呼び名を作れない行は飛ばすが、順位は画面の並びのまま(1位が飛んだら 2位から始まる)。
 */
export function deckMetaTopDecks(
  stat: WeeklyDeckUsageStatType,
  count = TOP_DECK_COUNT,
): DeckMetaTopDeck[] {
  const top: DeckMetaTopDeck[] = [];

  (stat.decks ?? [])
    .filter((deck) => deck.fingerprint !== "")
    .forEach((deck, index) => {
      const name = deckLabel(deck);
      if (name && top.length < count) {
        top.push({ rank: index + 1, name, usageRate: deck.usage_rate });
      }
    });

  return top;
}

/*
 * ランキングの説明文。上位のデッキと使用率、集計の元になった件数を入れる。
 * 集計が無い(取れなかった・その週の記録が無い)ときは固定の文。
 */
export function deckMetaRankingDescription(
  week: string,
  stat: WeeklyDeckUsageStatType | null,
): string {
  const top = stat ? deckMetaTopDecks(stat) : [];
  if (!stat || top.length === 0) return DECK_META_DESCRIPTION;

  const ranking = top
    .map(({ rank, name, usageRate }) => `${rank}位 ${name}（${(usageRate * 100).toFixed(1)}%）`)
    .join("、");

  return `${weekRangeLabel(week)}の週のポケカ（ポケモンカード）対戦環境のデッキ使用率ランキングです。${ranking}。バトレコの対戦記録のべ${stat.total_votes.toLocaleString("ja-JP")}件から集計した、デッキごとの使用率と勝率を掲載しています（β機能）。`;
}

import { MatchSummaryType } from "@app/types/match";
import { RecordType } from "@app/types/record";

/*
 * 年のバトルレポートの「今年のデッキ」に出すレシピ(デッキのバージョン)を、その年の記録から選ぶ。
 *
 * 上流のバージョン別の集計(deck_code_usage)は全期間の数字しか返さない。何年も使っているデッキで
 * それを使うと、2025年のレポートに 2026年に組み替えたレシピが出る(カードの勝敗はその年のもの)。
 * その年の記録は思い出の大会のために引いてあるので、記録のバージョンごとに対戦数を足して選ぶ。
 */

// デッキごとに、その年にいちばん多く対戦したバージョン(デッキコードの ID)。鍵はデッキの ID。
// 集計対象外にした記録と、対戦の無い記録は数えない。同じ対戦数なら、新しい記録のバージョンを残す
// (records は新しい順に並んでいる前提)。
export function pickYearDeckCodeIds(
  records: RecordType[],
  summaries: ReadonlyMap<string, MatchSummaryType>,
): Map<string, string> {
  // デッキ → (バージョン → 対戦数)。Map は入れた順を保つので、先に出てきた(新しい)バージョンが前に来る
  const countsByDeck = new Map<string, Map<string, number>>();

  for (const { data } of records) {
    if (data.ignore_stats_flg || !data.deck_id || !data.deck_code_id) continue;
    const total = summaries.get(data.id)?.total ?? 0;
    if (total <= 0) continue;

    const counts = countsByDeck.get(data.deck_id) ?? new Map<string, number>();
    counts.set(data.deck_code_id, (counts.get(data.deck_code_id) ?? 0) + total);
    countsByDeck.set(data.deck_id, counts);
  }

  const picked = new Map<string, string>();
  for (const [deckId, counts] of countsByDeck) {
    let best: { deckCodeId: string; count: number } | null = null;
    for (const [deckCodeId, count] of counts) {
      if (!best || count > best.count) best = { deckCodeId, count };
    }
    if (best) picked.set(deckId, best.deckCodeId);
  }
  return picked;
}

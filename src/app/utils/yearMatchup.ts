import { OpponentDeckUsageItemType } from "@app/types/opponent_deck_usage_stat";

/*
 * 年のバトルレポートの「得意な相手・苦手な相手」(RecapMatchupCard)を選ぶ。
 *
 * 相手のデッキごとの勝敗から、いちばん勝てた相手といちばん苦戦した相手を1つずつ出す。
 * 対戦の少ない相手の 100% や 0% を拾わないよう、
 *   - 勝敗の付いた対戦が MIN_MATCHUP_MATCHES 戦以上の相手だけを候補にし、
 *   - 並べるときは勝ちと負けを1つずつ足した率((勝ち+1)/(勝敗+2))で比べる
 *     (3戦3勝 = 0.80 より 20戦18勝 = 0.86 を上にする。出す数字は実際の勝敗と勝率)。
 */

// 候補にする最低の対戦数(引き分けを除く)
export const MIN_MATCHUP_MATCHES = 3;

export type YearMatchups = {
  // いちばん勝てた相手
  best: OpponentDeckUsageItemType;
  // いちばん苦戦した相手
  worst: OpponentDeckUsageItemType;
};

function decided(item: OpponentDeckUsageItemType): number {
  return item.wins + item.losses;
}

// 並べるための率。対戦が少ないほど 50% に寄せる
function adjustedRate(item: OpponentDeckUsageItemType): number {
  return (item.wins + 1) / (decided(item) + 2);
}

// カードに出る勝率(引き分けを除いた勝敗から)
function actualRate(item: OpponentDeckUsageItemType): number {
  return item.wins / decided(item);
}

/*
 * 候補が2つ以上あり、いちばん上といちばん下で勝率に差があるときだけ返す
 * (どの相手にも同じように勝っている・負けている人に「得意」「苦手」を作らない)。
 * デッキ名を記録していない相手は、どのデッキか言えないので候補にしない。
 *
 * 差があるかは、カードに出る実際の勝率で確かめる。並べるための率だけで比べると、
 * 5戦5勝と3戦3勝の2つしか無い人に、3戦3勝(勝率 100%)を「苦戦した相手」として出してしまう
 * (全勝どうし・全敗どうしでも、対戦数が違えば並べるための率は違う)。
 */
export function pickYearMatchups(decks: OpponentDeckUsageItemType[]): YearMatchups | null {
  const candidates = decks
    .filter((item) => item.deck_info.trim() !== "" && decided(item) >= MIN_MATCHUP_MATCHES)
    // 率の高い順。同じ率なら対戦の多い相手を前に(得意の側では根拠の多いほうを出す)
    .sort((a, b) => adjustedRate(b) - adjustedRate(a) || decided(b) - decided(a));
  if (candidates.length < 2) return null;

  const best = candidates[0];
  // 苦手の側も、同じ率なら対戦の多い相手を出す
  const lowest = adjustedRate(candidates[candidates.length - 1]);
  const worst = candidates
    .filter((item) => adjustedRate(item) === lowest)
    .sort((a, b) => decided(b) - decided(a))[0];

  if (best === worst) return null;
  // 上流の勝率(win_rate)もカードに出すので、そちらでも逆転していないことを確かめる
  if (actualRate(best) <= actualRate(worst) || best.win_rate <= worst.win_rate) return null;

  return { best, worst };
}

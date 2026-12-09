// プラットフォーム週次デッキ使用率(weekly_usage)に、あるデッキ(スプライト集合)を
// 突き合わせて「環境の中での立ち位置」を求める共通ロジック。
// 施策E-2(環境の窓カード)・E-3(暫定値の環境補完)・対戦詳細で共有する。

import { deckFingerprintKey, fingerprintKey } from "@app/utils/fingerprint";
import { lastWeekValue } from "@app/utils/week";
import {
  WeeklyDeckUsageGroupingType,
  WeeklyDeckUsageItemType,
  WeeklyDeckUsageStatType,
} from "@app/types/weekly_deck_usage_stat";
import { MatchPokemonSpriteType } from "@app/types/pokemon_sprite";

// 「ランキング対象」= 「その他」(空指紋)を除いたデッキ変種を、使用率(count)降順・
// 同率は勝率降順に整列して返す。順位はこの並びの index+1。
export function rankableDecks(stat: WeeklyDeckUsageStatType): WeeklyDeckUsageItemType[] {
  return [...stat.decks.filter((d) => d.fingerprint !== "")].sort(
    (a, b) => b.count - a.count || b.win_rate - a.win_rate,
  );
}

export type DeckEnvPosition = {
  rank: number; // 1始まりの環境順位
  // 該当デッキの集計行(使用率・勝率など)。使用率は「その他」を含む全体件数が分母の usage_rate を使う
  row: WeeklyDeckUsageItemType;
};

// 突き合わせたいデッキのスプライトIDから、環境上の立ち位置を返す。
// 指紋が空(スプライト未設定)か、ランキングに載っていなければ null。
export function findDeckPosition(
  stat: WeeklyDeckUsageStatType,
  spriteIds: string[],
): DeckEnvPosition | null {
  const fp = fingerprintKey(spriteIds);
  if (fp === "") return null;
  const rankable = rankableDecks(stat);
  const idx = rankable.findIndex((d) => d.fingerprint === fp);
  if (idx < 0) return null;
  return { rank: idx + 1, row: rankable[idx] };
}

export type FirstSpriteEnvPosition = DeckEnvPosition & {
  // 行に束ねられた内訳のうち、突き合わせたデッキ(組み合わせ単位)に当たるもの。
  // 内訳に見つからなければ null(行の中での割合は出せない)。
  member: WeeklyDeckUsageItemType | null;
};

/*
 * 1体目でまとめた集計(grouping=first_sprite)の中で、あるデッキが属する行の立ち位置を返す。
 * 行は集計側で「その組み合わせで最も多く1体目に置かれたスプライト」で束ねられているため、
 * 先に内訳(members)の組み合わせ指紋で親行を探し、無ければ自分の1体目の指紋で探す
 * (環境の窓カードと同じ引き当て方)。スプライト未設定かランキング外なら null。
 */
export function findFirstSpritePosition(
  stat: WeeklyDeckUsageStatType,
  sprites: Pick<MatchPokemonSpriteType, "id" | "position">[],
): FirstSpriteEnvPosition | null {
  const exactFp = deckFingerprintKey(sprites, "exact");
  const firstFp = deckFingerprintKey(sprites, "first_sprite");
  if (exactFp === "" || firstFp === "") return null;
  const rankable = rankableDecks(stat);
  let idx = rankable.findIndex((d) => d.members?.some((m) => m.fingerprint === exactFp));
  if (idx < 0) idx = rankable.findIndex((d) => d.fingerprint === firstFp);
  if (idx < 0) return null;
  const row = rankable[idx];
  return {
    rank: idx + 1,
    row,
    member: row.members?.find((m) => m.fingerprint === exactFp) ?? null,
  };
}

// 先週の週次デッキ使用率を取得する。取得できなければ null。
async function fetchLastWeekUsage(
  grouping: WeeklyDeckUsageGroupingType,
): Promise<WeeklyDeckUsageStatType | null> {
  try {
    const res = await fetch(
      `/api/deck_meta/weekly_usage?week=${lastWeekValue()}&grouping=${grouping}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// 施策E-3: 自分のデッキのスプライトから、先週の環境での立ち位置(順位・環境平均勝率)を引く。
// 「暫定値の環境補完(借りて→返す)」で、個人勝率の錨となる同デッキの環境平均勝率を得るために使う。
// 組み合わせ単位の立ち位置だけを使うため、1体目でまとめた集計は取得しない。
export async function fetchDeckEnv(
  spriteIds: string[],
): Promise<{ position: DeckEnvPosition | null; hasEnvData: boolean } | null> {
  if (spriteIds.length === 0) return null;
  const stat = await fetchLastWeekUsage("exact");
  if (!stat) return null;
  return {
    position: findDeckPosition(stat, spriteIds),
    hasEnvData: rankableDecks(stat).length > 0,
  };
}

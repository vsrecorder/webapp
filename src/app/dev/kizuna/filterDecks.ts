import type { DevKizunaDeck } from "@app/dev/kizuna/types";
import { KIZUNA_TIERS, kizunaTierOf } from "@app/utils/kizuna";

/*
 * 作業機専用のきずな一覧（/dev/kizuna）の絞り込みと並べ替え。
 * 画面から切り離して、テストできるようにしている。
 */

export type SortKey =
  | "level"
  | "matches"
  | "days"
  | "codes"
  | "memo"
  | "created"
  | `metric:${string}`;

export type DeckFilter = {
  // 段階名（KIZUNA_TIERS の name）。null なら全段階
  tier: string | null;
  minMatches: number;
  // ユーザー（u_ で始まるID）。null なら全員
  userId: string | null;
  includeArchived: boolean;
};

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "level", label: "きずなLv." },
  { key: "matches", label: "対戦数" },
  { key: "days", label: "記録のある日数" },
  { key: "codes", label: "デッキコード数" },
  { key: "memo", label: "メモの記入率" },
  { key: "created", label: "登録日" },
  { key: "metric:loyalty", label: "逆境ロイヤルティの点" },
  { key: "metric:devotion", label: "一途度の点" },
  { key: "metric:care", label: "手入れ度の点" },
  { key: "metric:days", label: "同行日数の点" },
  { key: "metric:trust", label: "託し度の点" },
  { key: "metric:narrative", label: "語り度の点" },
];

export function memoRate(deck: DevKizunaDeck): number {
  return deck.matchCount > 0 ? deck.matchMemoCount / deck.matchCount : 0;
}

export function winRate(deck: DevKizunaDeck): number {
  return deck.matchCount > 0 ? deck.wins / deck.matchCount : 0;
}

function sortValue(deck: DevKizunaDeck, key: SortKey): number | string {
  switch (key) {
    case "level":
      return deck.level;
    case "matches":
      return deck.matchCount;
    case "days":
      return deck.eventDayCount;
    case "codes":
      return deck.deckCodeCount;
    case "memo":
      return memoRate(deck);
    case "created":
      return deck.createdAt;
    default: {
      const metricKey = key.slice("metric:".length);
      return deck.metrics.find((m) => m.key === metricKey)?.points ?? 0;
    }
  }
}

export function filterDecks(decks: DevKizunaDeck[], filter: DeckFilter): DevKizunaDeck[] {
  return decks.filter(
    (d) =>
      (filter.tier === null || kizunaTierOf(d.level).name === filter.tier) &&
      d.matchCount >= filter.minMatches &&
      (filter.userId === null || d.userId === filter.userId) &&
      (filter.includeArchived || !d.archived),
  );
}

// 並べ替える。同じ値どうしはユーザー・デッキのID順にして、表示が揺れないようにする。
// 登録日の分からないデッキ（書き出し中に作られた）は、向きに関係なく末尾に回す
// （空文字のまま比べると、いちばん古いデッキとして先頭に並んでしまう）
export function sortDecks(decks: DevKizunaDeck[], key: SortKey, ascending: boolean): DevKizunaDeck[] {
  return [...decks].sort((a, b) => {
    if (key === "created" && (a.createdAt === "") !== (b.createdAt === "")) {
      return a.createdAt === "" ? 1 : -1;
    }
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    if (va !== vb) {
      const cmp = va < vb ? -1 : 1;
      return ascending ? cmp : -cmp;
    }
    if (a.userId !== b.userId) return a.userId < b.userId ? -1 : 1;
    return a.deckId < b.deckId ? -1 : a.deckId > b.deckId ? 1 : 0;
  });
}

// 段階ごとのデッキ数（KIZUNA_TIERS の並び＝高い段階から）
export function countByTier(decks: DevKizunaDeck[]): { name: string; min: number; count: number }[] {
  const counts = new Map<string, number>();
  for (const d of decks) {
    const name = kizunaTierOf(d.level).name;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return KIZUNA_TIERS.map((t) => ({ name: t.name, min: t.min, count: counts.get(t.name) ?? 0 }));
}

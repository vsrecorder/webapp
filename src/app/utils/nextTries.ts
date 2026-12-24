import { MatchNextTryType, parseMatchNextTries } from "@app/types/match_next_try";
import { toJSTDateString } from "@app/utils/date";

/*
 * 前回の「次に試すこと」(同じデッキの対戦メモに書いた「次に試すこと：」の行)を、
 * 記録の詳細ページで見せるための決まりごと。カードを出す側(NextTryNotes)と、カードを
 * 骨格に出すために先に取る側(サーバ・記録の作成・記録情報モーダル)で共有する。
 */

// 見せる件数の上限。ホームの記録中カードも同じ件数を取る(そのまま骨格の手がかりにするため)
export const NEXT_TRIES_LIMIT = 3;

/*
 * カードを出す記録か。使用デッキがあり、開催日が今日以降の記録だけ。これから・いま出る大会の
 * 記録で見返すためのもので、過去の記録に「その後に書いたメモ」が並ぶと、どの時点の話か
 * 分からなくなる。
 */
export function showsNextTries(
  { deckId, eventDate }: { deckId: string; eventDate: string },
  today: string,
): boolean {
  return !!deckId && !!eventDate && toJSTDateString(eventDate) >= today;
}

// この記録で書いたメモは除く(「前回の」ではないため)。まだ作っていない記録では渡さない
export function nextTriesQuery(deckId: string, excludeRecordId?: string): URLSearchParams {
  return new URLSearchParams({
    deck_id: deckId,
    ...(excludeRecordId ? { exclude_record_id: excludeRecordId } : {}),
    limit: String(NEXT_TRIES_LIMIT),
  });
}

// 補助の表示なので、失敗・形違いは「分からない」(null)にして、画面は壊さない
export async function fetchNextTries(url: string): Promise<MatchNextTryType[] | null> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const body: unknown = await res.json().catch(() => null);
  return parseMatchNextTries(body);
}

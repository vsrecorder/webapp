import { cache } from "react";

import { DeckGetResponseType, DecksInitialDataType } from "@app/types/deck";
import { DeckUsageStatType } from "@app/types/deck_usage_stat";
import { KizunaType } from "@app/types/kizuna";
import {
  DeckListFilter,
  isDeckListFilterEmpty,
  parseDeckListFilter,
  upstreamDeckFilterQueryString,
} from "@app/utils/deckListFilter";
import { DECK_PAGE_LIMIT, toDeckPage } from "@app/utils/deckListPage";
import { DeckListSort } from "@app/utils/deckListPrefs";
import { DECK_USAGE_ALL_TIME_QUERY } from "@app/utils/excludeDefaultMatches";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * デッキ一覧(/decks)の初期表示に要るデータを、サーバ側(ページの描画)から上流へ直接取る。
 * ブラウザからは BFF(/api/decks・/api/users/[id]/kizuna・/api/users/[id]/deck-usage)を使う。
 *
 * クライアントで取ると
 * 「HTML → JS → ハイドレーション → API 3本 → 描画」の直列になり、サーバで取れば
 * HTML(RSC)の時点でカードが載る。上流は本番 p50 で 30〜70ms なので、3本を並列に取っても
 * ページの応答が遅れるのはその程度で、クライアント側の往復(端末では 100〜300ms)が丸ごと消える。
 *
 * どれかが取れなくても null にしてページは出す(クライアントが取り直す)。
 */

/*
 * 上流(GET /api/v1beta/decks)の一覧の URL。BFF(/api/decks)とサーバ描画(deckListServer)が同じ URL で取る。
 * 1件多く(limit+1)取り、はみ出した1件の有無で次ページの有無を決める(toDeckPage)。
 * 絞り込みは上流のキーに直して付ける(条件が無ければ何も付かない)。
 */
export function deckListUpstreamUrl({
  archived,
  cursor = "",
  filter,
  sort = "",
  limit = DECK_PAGE_LIMIT + 1,
}: {
  archived: boolean;
  // 続きを取るカーソル(直前のページの最後のデッキの cursor)。形は並びごとに違い、上流は別の並びの
  // カーソルを 400 にする。並びを変えたら先頭(空)から取り直すこと
  cursor?: string;
  filter?: DeckListFilter;
  // 並び順。既定(登録が新しい順)なら何も付けない(並びを知らない古い上流とも同じ URL になる)
  sort?: DeckListSort;
  limit?: number;
}): string {
  // カーソルは base64 で、並びを指定したときは + や / を含むことがある。upstreamUrl が値をエスケープする
  const base = upstreamUrl`/api/v1beta/decks?limit=${limit}&archived=${archived}&cursor=${cursor}`;
  const filterQuery = filter ? upstreamDeckFilterQueryString(filter) : "";
  const sortQuery = sort ? `sort=${sort}` : "";
  const query = [filterQuery, sortQuery].filter(Boolean).join("&");

  return query ? `${base}&${query}` : base;
}

async function getFirst<T>(label: string, url: string, headers: HeadersInit): Promise<T | null> {
  try {
    return await fetchUpstream<T>(url, { method: "GET", headers });
  } catch (error) {
    console.error(`failed to fetch ${label} for the decks page`, error);
    return null;
  }
}

// 選択中タブ(利用中/アーカイブ済み)のデッキの1ページ目・きずな・全期間の戦績。
// 同じリクエスト内で同じ引数で二度呼ばれても1回で済ませる。
// filterQuery は絞り込みの条件(deckListFilterKey の形 = ページの URL のクエリ)。cache の引数は
// 同じ値どうしで比べるので、オブジェクトではなく文字列で受ける。sort は並び順(cookie から読んだ値)
export const getDecksInitialData = cache(
  async (
    userId: string,
    archived: boolean,
    filterQuery: string = "",
    sort: DeckListSort = "",
  ): Promise<DecksInitialDataType> => {
  const headers: HeadersInit = {
    Accept: "application/json",
    Authorization: "Bearer " + signUpstreamToken(userId),
  };

  const filterParams = new URLSearchParams(filterQuery);
  const filter = parseDeckListFilter((key) => filterParams.get(key));
  const isFiltered = !isDeckListFilterEmpty(filter);

  const [decks, kizuna, usage] = await Promise.all([
    getFirst<DeckGetResponseType>(
      "decks",
      // BFF(/api/decks)と同じく1件多く取り、次ページの有無を決める
      deckListUpstreamUrl({ archived, filter, sort }),
      headers,
    ),
    getFirst<KizunaType>("kizuna", upstreamUrl`/api/v1beta/users/${userId}/kizuna`, headers),
    getFirst<DeckUsageStatType>(
      "deck usage",
      // 戦績は不戦勝・不戦敗を除く(excludeDefaultMatches)。クライアント側の取り直しと同条件
      upstreamUrl`/api/v1beta/users/${userId}/deck_usage?${new URLSearchParams(DECK_USAGE_ALL_TIME_QUERY)}`,
      headers,
    ),
  ]);

  /*
   * 利用中が0件なら、アーカイブ済みの有無まで確かめる。「デッキが1つも無い人」には状態切替の
   * バーを出さないので、分からないまま描くと、ブラウザで調べ終えたときにバーの分だけ下が動く。
   */
  // 絞り込み中の0件は「利用中のデッキが無い」ことを意味しないので、確かめない
  // (絞り込み中は、デッキが1つも無い人向けの表示にしない。templates/Decks)
  const noDecksInUse =
    !archived && !isFiltered && Array.isArray(decks?.decks) && decks.decks.length === 0;
  const archivedDecks = noDecksInUse
    ? await getFirst<DeckGetResponseType>(
        "archived decks",
        deckListUpstreamUrl({ archived: true, limit: 1 }),
        headers,
      )
    : null;

  return {
    // 描画ごとに振る。戻る操作で使い回されたかをクライアントが見分けるために使う
    renderId: crypto.randomUUID(),
    // 想定外の形(decks が配列でない)は使わない。クライアントが BFF から取り直して検査する
    decks: decks && Array.isArray(decks.decks) ? toDeckPage(decks) : null,
    kizuna,
    usage,
    hasArchived: Array.isArray(archivedDecks?.decks) ? archivedDecks.decks.length > 0 : null,
  };
  },
);

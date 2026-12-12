import { DeckDetailInitialDataType, DeckGetByIdResponseType } from "@app/types/deck";
import { DeckUsageStatType } from "@app/types/deck_usage_stat";
import { KizunaType } from "@app/types/kizuna";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";
import { findDeckPosition } from "@app/utils/deckEnv";
import { DECK_USAGE_ALL_TIME_QUERY } from "@app/utils/excludeDefaultMatches";
import { fingerprintKey } from "@app/utils/fingerprint";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";
import { fetchWeeklyDeckUsage } from "@app/utils/weeklyDeckUsageUpstream";
import { lastWeekValue } from "@app/utils/week";

/*
 * デッキ詳細(/decks/[id])の初期表示に要るデータを、サーバ側(ページの描画)から上流へ直接取る。
 * デッキ一覧(deckListServer)と同じ型。ブラウザからは BFF を使う。
 *
 * クライアントで取ると、デッキ本体 → 戦績 → 環境平均 がばらばらに届き、届くたびに
 * 対戦成績・価値メーターの高さが変わって、下のきずな以降が何度も押し下がる
 * (読み込み中の形を置いても、戦績の有無や対戦数で高さが違うので揃えきれない)。
 * サーバで取れば、最初の描画から中身が出そろう。
 *
 * どれかが取れなくても null にしてページは出す(クライアントが取り直す)。
 */

async function getFirst<T>(label: string, request: () => Promise<T>): Promise<T | null> {
  try {
    return await request();
  } catch (error) {
    console.error(`failed to fetch ${label} for the deck page`, error);
    return null;
  }
}

/*
 * withEnv … 先週の環境での同デッキの平均勝率も引くか(価値メーターが有効なときだけ)。
 * 週次の使用率は利用者によらない共通のデータで、サーバ側の Data Cache に載っている
 * (fetchWeeklyDeckUsage)。突き合わせまでここで済ませ、ブラウザへは勝率の数字だけを渡す
 * (集計そのものは数十 KB あり、ブラウザに取らせるとそのぶん通信が増える)。
 */
export async function getDeckDetailInitialData(
  userId: string,
  deckId: string,
  withEnv: boolean,
): Promise<DeckDetailInitialDataType> {
  const headers: HeadersInit = {
    Accept: "application/json",
    Authorization: "Bearer " + signUpstreamToken(userId),
  };
  const get = <T>(url: string) => fetchUpstream<T>(url, { method: "GET", headers });
  const week = lastWeekValue();

  const [deck, kizuna, usage, weekly] = await Promise.all([
    getFirst("deck", () =>
      get<DeckGetByIdResponseType>(upstreamUrl`/api/v1beta/decks/${deckId}`),
    ),
    getFirst("kizuna", () => get<KizunaType>(upstreamUrl`/api/v1beta/users/${userId}/kizuna`)),
    getFirst("deck usage", () =>
      // 戦績は不戦勝・不戦敗を除く(excludeDefaultMatches)。クライアント側の取り直しと同条件
      get<DeckUsageStatType>(
        upstreamUrl`/api/v1beta/users/${userId}/deck_usage?${new URLSearchParams(DECK_USAGE_ALL_TIME_QUERY)}`,
      ),
    ),
    withEnv
      ? getFirst<WeeklyDeckUsageStatType>("weekly deck usage", () =>
          fetchWeeklyDeckUsage(week, "exact"),
        )
      : null,
  ]);

  // 想定外の形は使わない(クライアントが BFF から取り直す)
  const validDeck = deck && Array.isArray(deck.pokemon_sprites) ? deck : null;
  const spriteIds = validDeck ? validDeck.pokemon_sprites.map((s) => s.id) : null;

  return {
    // 描画ごとに振る。戻る操作で使い回されたかをクライアントが見分けるために使う
    renderId: crypto.randomUUID(),
    deck: validDeck,
    kizuna,
    usage,
    env:
      spriteIds && weekly && Array.isArray(weekly.decks)
        ? {
            week,
            spriteKey: fingerprintKey(spriteIds),
            winRate: findDeckPosition(weekly, spriteIds)?.row.win_rate ?? null,
          }
        : null,
  };
}

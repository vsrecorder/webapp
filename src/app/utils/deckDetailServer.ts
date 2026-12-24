import { cache } from "react";

import { DeckDetailInitialDataType, DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { DeckUsageStatType } from "@app/types/deck_usage_stat";
import { KizunaType } from "@app/types/kizuna";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";
import { findDeckPosition } from "@app/utils/deckEnv";
import { DeckSkeletonHint, deckSkeletonHint } from "@app/utils/deckSkeletonHint";
import { DECK_USAGE_ALL_TIME_QUERY } from "@app/utils/excludeDefaultMatches";
import { fingerprintKey } from "@app/utils/fingerprint";
import { fetchUpstream, UpstreamError, upstreamUrl } from "@app/utils/upstream";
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
 * デッキ本体を取る。開いた人に見せられないデッキ(他人の非公開デッキ・削除済み・存在しない ID は
 * 上流が 403/404、形の不正な ID は 400 を返す)なら "unavailable" を返す。これは想定どおりの応答なので、エラーとして
 * ログに残さない(共有された URL を開かれるたびに残っていた)。
 * ほかの失敗(上流の障害など)は null にして、クライアントに取り直させる。
 */
async function getDeck(
  request: () => Promise<DeckGetByIdResponseType>,
): Promise<DeckGetByIdResponseType | "unavailable" | null> {
  try {
    return await request();
  } catch (error) {
    if (error instanceof UpstreamError && error.fromCoreApi && error.bodyIsJson) {
      // 400 は ID の形が不正なとき(手で打ち間違えた URL など)
      if (error.status === 400 || error.status === 403 || error.status === 404) {
        return "unavailable";
      }
    }
    console.error("failed to fetch deck for the deck page", error);
    return null;
  }
}

/*
 * 全バージョン(デッキコード)の一覧。1つ前のバージョンがあるかで「デッキ」のカードの高さが変わる。
 * 見せられないデッキではデッキ本体と同じく 403/404 が返るので、ログに残すのは障害のときだけにする。
 */
async function getDeckCodes(
  request: () => Promise<DeckCodeType[]>,
): Promise<DeckCodeType[] | null> {
  try {
    const deckcodes = await request();
    return Array.isArray(deckcodes) ? deckcodes : null;
  } catch (error) {
    if (!(error instanceof UpstreamError && [400, 403, 404].includes(error.status))) {
      console.error("failed to fetch deck codes for the deck page", error);
    }
    return null;
  }
}

/*
 * withEnv … 先週の環境での同デッキの平均勝率も引くか(価値メーターが有効なときだけ)。
 * 週次の使用率は利用者によらない共通のデータで、サーバ側の Data Cache に載っている
 * (fetchWeeklyDeckUsage)。突き合わせまでここで済ませ、ブラウザへは勝率の数字だけを渡す
 * (集計そのものは数十 KB あり、ブラウザに取らせるとそのぶん通信が増える)。
 *
 * 1回の描画の中では layout(骨格の手がかり)と page で結果を共有する(cache)。
 */
export const getDeckDetailInitialData = cache(async function getDeckDetailInitialData(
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

  const [deck, deckcodes, kizuna, usage, weekly] = await Promise.all([
    getDeck(() => get<DeckGetByIdResponseType>(upstreamUrl`/api/v1beta/decks/${deckId}`)),
    getDeckCodes(() =>
      get<DeckCodeType[]>(upstreamUrl`/api/v1beta/decks/${deckId}/deckcodes`),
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

  /*
   * 開いた人のデッキでなければ見せない。公開デッキは他人でも上流から取れてしまうが、
   * デッキ詳細は持ち主だけのページ(戦績・きずな・操作は開いた本人のものとして出す)。
   */
  const fetchedDeck = deck === "unavailable" ? null : deck;
  const unavailable =
    deck === "unavailable" ||
    (fetchedDeck !== null && !!fetchedDeck.user_id && fetchedDeck.user_id !== userId);
  // 想定外の形は使わない(クライアントが BFF から取り直す)
  const validDeck =
    !unavailable && fetchedDeck && Array.isArray(fetchedDeck.pokemon_sprites)
      ? fetchedDeck
      : null;
  const spriteIds = validDeck ? validDeck.pokemon_sprites.map((s) => s.id) : null;

  return {
    // 描画ごとに振る。戻る操作で使い回されたかをクライアントが見分けるために使う
    renderId: crypto.randomUUID(),
    deckUnavailable: unavailable,
    deck: validDeck,
    // 見せられないデッキのバージョンは渡さない
    deckcodes: validDeck ? deckcodes : null,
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
});

/*
 * 骨格の手がかりを待つ上限。取り終えるまで骨格も出せないので短くする。間に合わなければ
 * 手がかり無しで進める(骨格は既定の形になる。取得そのものは続き、page がそのまま使う)。
 */
export const DECK_SKELETON_TIMEOUT_MS = 500;

export async function getDeckSkeletonHint(
  userId: string,
  deckId: string,
  withEnv: boolean,
): Promise<DeckSkeletonHint | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), DECK_SKELETON_TIMEOUT_MS);
  });

  try {
    const initial = await Promise.race([
      getDeckDetailInitialData(userId, deckId, withEnv),
      timeout,
    ]);
    return initial && deckSkeletonHint(deckId, initial);
  } catch {
    // 見た目を寄せるためだけの取得なので、失敗しても画面は止めない
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

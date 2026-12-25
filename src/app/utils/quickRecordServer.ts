import { cache } from "react";

import { DeckData } from "@app/types/deck";
import { RecordGetResponseType } from "@app/types/record";
import { fetchCoreApi } from "@app/utils/coreApiFetch";
import { DECK_OPTIONS_SORT } from "@app/utils/deckOptions";
import { QuickRecordSkeletonHint } from "@app/utils/quickRecordSkeletonHint";
import { upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";
import { withinLimit } from "@app/utils/withinLimit";

/*
 * クイック記録(/records/quick)がサーバの描画で使うデータ。
 *
 * layout(骨格の手がかり)と page で同じものを使うので、1回の描画の中では結果を共有する(cache)。
 * どちらも、直前に作ったデッキ・記録を必ず含めたいので、要求をまたいではキャッシュしない。
 */
function get(userId: string, url: string): Promise<Response> {
  // 一覧はトークンの uid 基準(要認証)のため、webapp の /api routes と同じ方式で短命 JWT を署名して呼ぶ
  return fetchCoreApi(url, {
    cache: "no-store",
    method: "GET",
    headers: {
      Authorization: "Bearer " + signUpstreamToken(userId),
      Accept: "application/json",
    },
  });
}

// 「使用デッキ」の選択肢を先に取ってから描画する。クライアントで取りに行くと、
// デッキを持つユーザーでは欄が後から現れる(ポップイン)ため、初回描画に間に合わせる。
// upstream の /decks/all はアーカイブ済みを除外して返す。並びは、クライアントの取り直し(BFF)と同じ
// 「最近使った順」(utils/deckOptions。お気に入りが先頭、使った日と登録した日の新しいほうが新しい順)。
//
// 失敗時は null を返し、クライアント側の取得に委ねる(「デッキ0件」と区別する)。
export const getQuickRecordDecks = cache(async function getQuickRecordDecks(
  userId: string,
): Promise<DeckData[] | null> {
  const res = await get(userId, upstreamUrl`/api/v1beta/decks/all?sort=${DECK_OPTIONS_SORT}`);
  if (res.status !== 200) return null;

  const data = await res.json();
  return Array.isArray(data) ? data : [];
});

// 対戦記録が1件でもあるかを判定する。
// 「最初の1件」を作るための簡素化フォームなので、既に記録があるユーザーは対象外。
//
// 注意: user_stat の total_records は使えない。`/users/:id/stats` はクエリ無しだと
// 「当月」の集計を返すため（全期間ではない）、月初に履歴のあるユーザーを 0 件と誤判定する。
// records 一覧を limit=1 で引き、返ってきた件数で判定する（Dashboard.tsx と同じ方式）。
//
// 失敗時は null を返し、呼び出し側は「リダイレクトしない」側に倒す
// （このページは記録0件ユーザーがW0＝最初の1件へ到達する主導線であり、
// 判定できないことを理由に塞ぐ損失のほうが、簡素化フォームを使えてしまう損失より大きい）。
export const hasAnyRecord = cache(async function hasAnyRecord(
  userId: string,
): Promise<boolean | null> {
  const res = await get(userId, upstreamUrl`/api/v1beta/records?limit=1`);
  if (res.status !== 200) return null;

  const data: RecordGetResponseType = await res.json();
  return data.records.length > 0;
});

/*
 * 骨格の手がかりを待つ上限。取り終えるまで骨格も出せないので短くする。間に合わなければ
 * 手がかり無しで進める(骨格は既定の形になる。取得そのものは続き、page がそのまま使う)。
 */
export const QUICK_RECORD_SKELETON_TIMEOUT_MS = 500;

export async function getQuickRecordSkeletonHint(
  userId: string,
): Promise<QuickRecordSkeletonHint> {
  const signal = AbortSignal.timeout(QUICK_RECORD_SKELETON_TIMEOUT_MS);
  const [decks, hasRecord] = await Promise.all([
    withinLimit(getQuickRecordDecks(userId), signal),
    withinLimit(hasAnyRecord(userId), signal),
  ]);

  return {
    hasDeck: decks ? decks.length > 0 : undefined,
    hasRecord: hasRecord ?? undefined,
  };
}

import { MatchSummariesGetResponseType } from "@app/types/match";
import { parseMatchNextTries } from "@app/types/match_next_try";
import { RecordGetByIdResponseType } from "@app/types/record";
import { todayJSTDateString } from "@app/utils/date";
import { nextTriesQuery, showsNextTries } from "@app/utils/nextTries";
import { getRecordNextCard } from "@app/utils/recordNextCardServer";
import { RecordSkeletonHint, recordShape } from "@app/utils/recordSkeletonHint";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * 記録詳細(/records/[id])を URL から直接開いた・再読み込みしたときの、骨格の手がかり。
 *
 * アプリの中から開くときは手前の画面で分かっている(recordSkeletonHint)が、ページごと
 * 開き直したときは何も覚えていない。骨格を送る前にサーバで取り、最初から実体の形で出す。
 *
 * 取り終えるまでページの最初の表示が待つので、上限を短くする。取れなければ手がかり無しで
 * 進める(骨格は既定の形になる。記録はこのあとブラウザが取るので、失敗はそちらで出る)。
 */
export const RECORD_SKELETON_TIMEOUT_MS = 500;

async function getOrNull<T>(
  url: string,
  headers: HeadersInit,
  signal: AbortSignal,
): Promise<T | null> {
  try {
    return await fetchUpstream<T>(url, { method: "GET", headers, signal });
  } catch {
    // 他人の記録・消した記録・時間切れなど。見た目を寄せるためだけの取得なのでログにも残さない
    return null;
  }
}

/*
 * 上限までに終わらなければ undefined(分からない)。中で呼ぶ処理には、時間切れの合図を
 * 受け取らず、上流に繋ぎ直して待つものもある(getHomeRecordsHead など)ので、外から打ち切る。
 */
async function withinLimit<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | undefined> {
  return Promise.race([
    promise.catch(() => undefined),
    new Promise<undefined>((resolve) => {
      if (signal.aborted) resolve(undefined);
      else signal.addEventListener("abort", () => resolve(undefined), { once: true });
    }),
  ]);
}

export async function getRecordSkeletonHint(
  userId: string,
  recordId: string,
  // cookie の値を名前で引く(閉じた案内を骨格に置かないため)
  cookie: (name: string) => string | undefined,
): Promise<RecordSkeletonHint> {
  const headers: HeadersInit = {
    Accept: "application/json",
    Authorization: "Bearer " + signUpstreamToken(userId),
  };

  // 続けて取るものがあっても、待つのは全部あわせて上限まで
  const signal = AbortSignal.timeout(RECORD_SKELETON_TIMEOUT_MS);

  const [record, summaries] = await Promise.all([
    getOrNull<RecordGetByIdResponseType>(
      upstreamUrl`/api/v1beta/records/${recordId}`,
      headers,
      signal,
    ),
    getOrNull<MatchSummariesGetResponseType>(
      upstreamUrl`/api/v1beta/matches/summary?${new URLSearchParams({ record_ids: recordId })}`,
      headers,
      signal,
    ),
  ]);

  // 他人の記録は中身を出さない(RecordById が「非公開」と出す)ので、手がかりも渡さない
  if (!record || record.user_id !== userId) return {};

  // 前回の「次に試すこと」は使用デッキが分からないと取れないので、記録のあとに取る。
  // カードを出す記録(使用デッキがあり、開催日が今日以降)だけなので、ほかの記録は待たない
  const showsTries = showsNextTries(
    { deckId: record.deck_id, eventDate: record.event_date },
    todayJSTDateString(),
  );
  const summary = summaries?.summaries?.find((s) => s.record_id === recordId);

  const [nextTries, nextCard] = await Promise.all([
    showsTries
      ? getOrNull<unknown>(
          upstreamUrl`/api/v1beta/matches/next_tries?${nextTriesQuery(record.deck_id, recordId)}`,
          headers,
          signal,
        ).then((json) => parseMatchNextTries(json) ?? undefined)
      : [],
    // 対戦の下に出る案内。対戦の件数・勝敗が分からなければ決められない
    summary
      ? withinLimit(
          getRecordNextCard({ userId, headers, record, summary, cookie, signal }),
          signal,
        )
      : undefined,
  ]);

  return {
    ...recordShape(record),
    nextTries,
    nextCard,
    matchCount: summary?.total,
  };
}

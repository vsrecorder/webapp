import { NextRequest, NextResponse } from "next/server";

import {
  DECK_SUMMARY_WAIT_MS,
  getCityleagueResultHint,
} from "@app/utils/cityleagueResultServer";
import { CityleagueResultSkeletonHintResponse } from "@app/utils/cityleagueResultSkeletonHint";

/*
 * 個別ページの骨格の手がかりを返す。
 *
 *   GET /cityleague_results/<大会のID>/skeleton_hint
 *
 * 画面の中のリンクに指が触れた時点で呼ぶ(CityleagueResultHintPrefetcher)。リンク元が知らないこと
 * (一覧に載っていない 9 位以下・分類の無いデッキの呼び名。リンクの一覧なら入賞そのもの)を届ける。
 * 骨格(loading.tsx)は、これが届くまで出るのを待つ(useCityleagueResultHint)。
 *
 * 作るものは layout が URL から直接開いたときに作るものと同じで、取得もページ本体と同じ
 * (同じ Data Cache に載る)。ページ本体の取得を、少し早く始めるだけになる。
 *
 * /api の下に置かないのは、nginx がページと同じ枠(1 秒 2 回・続けて 30 回まで)で数えるように
 * するため。キャッシュに無い大会では deckcard-api とバトラボへの問い合わせが走るので、
 * ページを開くのと同じ重さとして扱う。
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const officialEventId = /^\d+$/.test(id) ? Number(id) : NaN;

  const hint = await getCityleagueResultHint(officialEventId, DECK_SUMMARY_WAIT_MS).catch(
    () => undefined,
  );

  const body: CityleagueResultSkeletonHintResponse = { hint: hint ?? null };

  return NextResponse.json(body, {
    status: 200,
    headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}

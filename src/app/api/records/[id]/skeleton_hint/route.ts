import { NextRequest, NextResponse } from "next/server";

import { auth } from "@app/auth";

import { RecordSkeletonHintResponse } from "@app/utils/recordSkeletonHint";
import { getRecordSkeletonHint } from "@app/utils/recordSkeletonServer";

/*
 * 記録詳細の骨格の手がかりを返す。
 *
 *   GET /api/records/<記録のID>/skeleton_hint
 *
 * リンク元が記録の形(使用デッキの有無・対戦の件数・タグなど)を知らないときに、押した時点で呼ぶ
 * (prefetchRecordSkeletonHint)。骨格は、これが届くまで出るのを待つ。中身は、URL から直接開いたときに
 * layout が作るものと同じ。
 *
 * 他人の記録・消した記録・時間切れでは、空の手がかりを返す(骨格は既定の形になる。
 * 記録そのものの失敗は、開いた先が出す)。
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const hint = await getRecordSkeletonHint(
    session.user.id,
    id,
    (name) => request.cookies.get(name)?.value,
  );

  const body: RecordSkeletonHintResponse = { hint };

  return NextResponse.json(body, {
    status: 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}

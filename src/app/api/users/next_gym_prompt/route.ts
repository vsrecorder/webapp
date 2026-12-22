import { NextRequest, NextResponse } from "next/server";

import { auth } from "@app/auth";

import { NextGymPromptResponseType } from "@app/types/next_gym";
import { RecordGetByIdResponseType } from "@app/types/record";
import { UserType } from "@app/types/user";
import { UserGymGetResponseType } from "@app/types/user_gym";

import { isNextGymEnabled } from "@app/utils/featureFlags";
import { daysSinceSignup, isNewUser } from "@app/utils/nextGym";
import { getNextGymPrompt } from "@app/utils/nextGymServer";
import { getHomeRecordsHead } from "@app/utils/recordingNowServer";
import { fetchUpstream, upstreamErrorResponse, upstreamUrl } from "@app/utils/upstream";
import { signUpstreamToken } from "@app/utils/upstreamToken";

/*
 * 記録の詳細画面に案A「次はどこで対戦する？」を出すか、出すなら何を出すか
 * (SECOND_WEEK_PLAN.md 案A)。
 *
 * 出すのは、本人の記録で、始めたばかり(記録3件未満か登録から28日以内)で、
 * Myジムをまだ1店舗も登録していない人だけ。出す場面(当日の記録を終えたあと・
 * 後日まとめて入力したあと)は画面側が決めてから呼ぶ(utils/nextGym の isNextGymPromptTiming)。
 *
 * 判定とお店・次の予定の取得をまとめて1回で返す。画面から別々に取ると、
 * 出さない人にも3〜4本の往復が走る。
 */

const HIDE: NextGymPromptResponseType = { show: false };

function authHeaders(userId: string): HeadersInit {
  return {
    Accept: "application/json",
    Authorization: "Bearer " + signUpstreamToken(userId),
  };
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const recordId = new URL(request.url).searchParams.get("record_id") ?? "";
  if (recordId === "") {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  if (!isNextGymEnabled()) return NextResponse.json(HIDE);

  const userId = session.user.id;

  try {
    const [record, userGyms, records] = await Promise.all([
      fetchUpstream<RecordGetByIdResponseType>(upstreamUrl`/api/v1beta/records/${recordId}`, {
        method: "GET",
        headers: authHeaders(userId),
      }),
      fetchUpstream<UserGymGetResponseType>(upstreamUrl`/api/v1beta/users/my_gyms`, {
        method: "GET",
        headers: authHeaders(userId),
      }),
      getHomeRecordsHead(userId),
    ]);

    // 他人の記録(公開記録を開いた場合)には出さない
    if (record.user_id !== userId) return NextResponse.json(HIDE);

    // Myジムを登録済みなら案Aは要らない(ホームの「次の対戦」が受け持つ)
    if ((userGyms.user_gyms ?? []).length > 0) return NextResponse.json(HIDE);

    // 記録件数が取れなければ「始めたばかり」か判定できないので出さない(誤表示より非表示)
    if (!records) return NextResponse.json(HIDE);

    // 記録が3件以上の人だけ、登録からの日数を見る(3件未満なら日数によらず出す)
    let days: number | undefined;
    if (records.length >= 3) {
      const user = await fetchUpstream<UserType>(upstreamUrl`/api/v1beta/users/${userId}`, {
        method: "GET",
        headers: authHeaders(userId),
      }).catch(() => null);
      days = daysSinceSignup(user?.created_at);
    }

    if (!isNewUser({ totalRecords: records.length, daysSinceSignup: days })) {
      return NextResponse.json(HIDE);
    }

    const prompt = await getNextGymPrompt(record);

    const body: NextGymPromptResponseType = {
      show: true,
      record_id: prompt.recordId,
      shop: prompt.shop,
      next_event: prompt.nextEvent,
    };

    return NextResponse.json(body);
  } catch (error) {
    return upstreamErrorResponse(error);
  }
}

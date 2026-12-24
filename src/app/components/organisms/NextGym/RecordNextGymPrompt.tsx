"use client";

import { useState } from "react";
import useSWR, { preload } from "swr";

import NextGymPromptCard from "@app/components/organisms/NextGym/NextGymPromptCard";
import NextGymPromptCardSkeleton from "@app/components/organisms/NextGym/NextGymPromptCardSkeleton";
import { useRecordSkeletonHint } from "@app/components/organisms/Record/Skeleton/RecordSkeletonHintProvider";

import { MatchType } from "@app/types/match";
import { NextGymPromptResponseType } from "@app/types/next_gym";
import { RecordGetByIdResponseType } from "@app/types/record";

import { readClientCookie } from "@app/utils/clientCookie";
import { todayJSTDateString } from "@app/utils/date";
import {
  NEXT_GYM_PROMPT_DISMISSED_COOKIE,
  isNextGymPromptDismissed,
  isNextGymPromptTiming,
} from "@app/utils/nextGym";
import { RECORDING_DISMISSED_COOKIE, isRecordingDismissed } from "@app/utils/recordingNow";
import { rememberRecordNextCard } from "@app/utils/recordSkeletonHint";

const promptUrl = (recordId: string) =>
  `/api/users/next_gym_prompt?record_id=${encodeURIComponent(recordId)}`;

async function fetcher(url: string): Promise<NextGymPromptResponseType> {
  const res = await fetch(url, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) throw new Error("Failed to fetch");

  return res.json();
}

// 最後に入れた対戦の時刻(ISO文字列)。対戦が無ければ null
function lastMatchAtOf(matches: readonly MatchType[]): string | null {
  let latest = Number.NEGATIVE_INFINITY;

  for (const match of matches) {
    const time = new Date(match.created_at).getTime();
    if (!Number.isNaN(time) && time > latest) latest = time;
  }

  return Number.isFinite(latest) ? new Date(latest).toISOString() : null;
}

type Props = {
  record: RecordGetByIdResponseType;
  // 対戦一覧。取得前・取得失敗は null(出さない)
  matches: MatchType[] | null;
  // 対戦一覧を取っている最中か(matches が null なのが、取得前か失敗かを分ける)
  loadingMatches?: boolean;
};

export type RecordNextGymPromptState = {
  // 案内を出してよい場面か(utils/nextGym の isNextGymPromptTiming)。対戦一覧が無ければ false
  timing: boolean;
  // 出す・出さないが決まったか。API に聞いている最中だけ false
  settled: boolean;
  // API の答え。聞いていない(場面が違う・閉じた)ときと、聞いている最中は undefined
  prompt: NextGymPromptResponseType | undefined;
};

/*
 * 記録の詳細画面で、案A「次はどこで対戦する？」を出すかを決める(SECOND_WEEK_PLAN.md 案A)。
 *
 * 出す場面は記録のイベント日で分ける(utils/nextGym の isNextGymPromptTiming):
 * 後日まとめて入力した記録は対戦を1つ入れた時点から、当日の記録は「記録を終える」を
 * 押したか記録中の窓が過ぎてから。大会の合間に対戦を足している人には出さない。
 *
 * 出す相手(始めたばかりで Myジムが未登録の本人)とお店・次の予定は、
 * 場面が合ったときだけ API(/api/users/next_gym_prompt)に1回で聞く。
 *
 * 「次に向けて」のカード(NextStep/RecordNextStepCard)もこれを呼び、案Aが出るあいだは
 * 自分を出さない。同じ場面の判定を使い、API の答えは SWR が同じキーで1回にまとめる。
 */
export function useRecordNextGymPrompt(
  record: Pick<RecordGetByIdResponseType, "id" | "event_date">,
  matches: MatchType[] | null,
): RecordNextGymPromptState {
  // cookie は画面を開いた時点の値で足りる(閉じたらカード自身が消える)
  const [finished] = useState(() =>
    isRecordingDismissed(readClientCookie(RECORDING_DISMISSED_COOKIE), record.id),
  );
  const [dismissed] = useState(() =>
    isNextGymPromptDismissed(readClientCookie(NEXT_GYM_PROMPT_DISMISSED_COOKIE), record.id),
  );

  const timing =
    matches !== null &&
    isNextGymPromptTiming({
      eventDate: record.event_date,
      today: todayJSTDateString(),
      matchCount: matches.length,
      lastMatchAt: lastMatchAtOf(matches),
      finished,
    });

  const key = timing && !dismissed ? promptUrl(record.id) : null;

  const { data, error } = useSWR<NextGymPromptResponseType>(key, fetcher, {
    // 一度出したら、タブに戻るたびに取り直して消えたり変わったりしないようにする
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });

  return {
    timing,
    settled: key === null || data !== undefined || error !== undefined,
    prompt: key === null ? undefined : data,
  };
}

/*
 * 対戦を1件入れて作ったばかりの記録(クイック記録)の案内を、詳細画面へ移る前に取り始める。
 * 骨格の時点からカードを置けるよう、出ると分かったら手がかりとして覚える。
 */
export function preloadRecordNextGymPrompt(
  record: Pick<RecordGetByIdResponseType, "id" | "event_date">,
): void {
  const timing = isNextGymPromptTiming({
    eventDate: record.event_date,
    today: todayJSTDateString(),
    matchCount: 1,
    lastMatchAt: new Date().toISOString(),
    finished: false,
  });
  if (!timing) return;

  Promise.resolve(preload(promptUrl(record.id), fetcher))
    .then((data) => rememberRecordNextCard(record.id, data.show ? { kind: "gym" } : null))
    .catch(() => {
      // 取れなければ詳細画面が取り直す
    });
}

/*
 * 記録の詳細画面に、案A「次はどこで対戦する？」を出す。出さないときは何も描かない。
 *
 * 出るか決まるまでは、骨格(RecordDetailSkeleton)に置いてあったカードをそのまま続ける。
 * 何も描かないと、カードがいったん消えてまた出て、下が2回動く。
 */
export default function RecordNextGymPrompt({ record, matches, loadingMatches = false }: Props) {
  const { settled, prompt: data } = useRecordNextGymPrompt(record, matches);
  const { nextCard } = useRecordSkeletonHint(record.id);

  if ((loadingMatches || !settled) && nextCard?.kind === "gym") {
    return <NextGymPromptCardSkeleton placement="record" />;
  }

  if (!data || !data.show) return null;

  return (
    <NextGymPromptCard
      placement="record"
      recordId={data.record_id}
      shop={data.shop}
      nextEvent={data.next_event}
    />
  );
}

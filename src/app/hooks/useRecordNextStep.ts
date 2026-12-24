"use client";

import { useEffect, useMemo } from "react";
import useSWR from "swr";

import { useRecordNextGymPrompt } from "@app/components/organisms/NextGym/RecordNextGymPrompt";

import { useLocalStorageItem } from "@app/hooks/useLocalStorageItem";

import { MatchType } from "@app/types/match";
import { NextStepResponseType } from "@app/types/next_step";
import { RecordGetByIdResponseType } from "@app/types/record";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";

import { writeClientCookie } from "@app/utils/clientCookie";
import { writeLocalStorage } from "@app/utils/localStorageStore";
import {
  NEXT_STEP_DISMISSED_COOKIE,
  NEXT_STEP_DISMISSED_COOKIE_MAX_AGE,
  NEXT_STEP_DISMISSED_KEY,
  addNextStepDismissed,
  nextStepDismissedCookieValue,
  parseNextStepDismissed,
  summarizeNextStep,
} from "@app/utils/nextStep";
import {
  NextStepView,
  needsNextStepEnv,
  nextStepEnvWeek,
  nextStepView,
} from "@app/utils/nextStepView";
import { rememberRecordNextCard } from "@app/utils/recordSkeletonHint";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) throw new Error("Failed to fetch");

  return res.json();
}

export type RecordNextStepState = {
  // カードに出すもの。出さない・まだ決まらないときは null
  view: NextStepView | null;
  // 出す・出さないと中身が決まったか(環境での順位まで。順位の行で高さが変わる)
  settled: boolean;
  // × で閉じる。この記録では二度と出さない
  dismiss: () => void;
};

// 「次に向けて」のカードの中身を SWR に持つキー。カードは使用デッキ(名前・スプライト・コード)も
// 出すので、記録の使用デッキを変えた側がこのキーを取り直す
export function recordNextStepKey(recordId: string): string {
  return `/api/users/next_step?record_id=${encodeURIComponent(recordId)}`;
}

/*
 * 記録の詳細画面に「次に向けて」を出すかと、その中身(SECOND_WEEK_PLAN.md §6.5 案8)。
 *
 * 出すのは次がすべて揃ったとき。
 *   ・決着した対戦が2戦以上で、勝ちが負け以下(utils/nextStep の summarizeNextStep)
 *   ・案A「次はどこで対戦する？」と同じ場面(後日まとめて入力した記録はすぐ、当日の記録は
 *     「記録を終える」を押したか記録中の窓が過ぎてから)。大会の合間に対戦を足している人には出さない
 *   ・案Aのカードが出ていない(カードは1枚まで。案Aの判定に混ぜないため、案Aを先にする)
 *   ・この記録で × を押していない
 *   ・始めたばかりの本人(API /api/users/next_step が決める)
 *
 * 決まった結果(案Aも含めてどちらのカードが出るか)は、次にこの記録を開くときの骨格の
 * 手がかりとして覚える。記録情報モーダルも、詳細画面へ移る前にこれを呼んで先に決めておく。
 */
export function useRecordNextStep(
  record: Pick<RecordGetByIdResponseType, "id" | "event_date" | "created_at">,
  // 対戦一覧。取得前・取得失敗は null(出さない)
  matches: MatchType[] | null,
): RecordNextStepState {
  const gym = useRecordNextGymPrompt(record, matches);

  const summary = useMemo(() => (matches ? summarizeNextStep(matches) : null), [matches]);

  const dismissedRaw = useLocalStorageItem(NEXT_STEP_DISMISSED_KEY);
  const dismissed = parseNextStepDismissed(dismissedRaw).includes(record.id);

  const candidate =
    gym.timing &&
    gym.settled &&
    !gym.prompt?.show &&
    summary !== null &&
    summary.eligible &&
    !dismissed;

  const { data, error } = useSWR<NextStepResponseType>(
    candidate ? recordNextStepKey(record.id) : null,
    fetchJson,
    {
      // 一度出したら、タブに戻るたびに取り直して消えたり変わったりしないようにする
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    },
  );

  const shown = candidate && data?.show ? data : null;

  // SWR のキーを対戦の詳細(DisplayMatchDetailModal)と揃えてあり、取得は共有される
  const envKey =
    shown && summary && needsNextStepEnv(summary)
      ? `/api/deck_meta/weekly_usage?week=${nextStepEnvWeek(record)}`
      : null;
  const { data: envStat, error: envError } = useSWR<WeeklyDeckUsageStatType>(envKey, fetchJson, {
    revalidateOnFocus: false,
    dedupingInterval: 5 * 60 * 1000,
    shouldRetryOnError: false,
  });

  const view = useMemo(
    () =>
      shown && summary
        ? nextStepView({ summary, deck: shown.deck, archetypes: shown.archetypes, envStat })
        : null,
    [shown, summary, envStat],
  );

  const settled =
    matches !== null &&
    gym.settled &&
    (!candidate || data !== undefined || error !== undefined) &&
    (envKey === null || envStat !== undefined || envError !== undefined);

  const gymShown = !!gym.prompt?.show;
  useEffect(() => {
    if (!settled) return;
    rememberRecordNextCard(
      record.id,
      gymShown ? { kind: "gym" } : view ? { kind: "step", view } : null,
    );
  }, [settled, record.id, gymShown, view]);

  return {
    view,
    settled,
    dismiss: () => {
      const stored = addNextStepDismissed(dismissedRaw, record.id);
      writeLocalStorage(NEXT_STEP_DISMISSED_KEY, stored);
      writeClientCookie(
        NEXT_STEP_DISMISSED_COOKIE,
        nextStepDismissedCookieValue(stored),
        NEXT_STEP_DISMISSED_COOKIE_MAX_AGE,
      );
    },
  };
}

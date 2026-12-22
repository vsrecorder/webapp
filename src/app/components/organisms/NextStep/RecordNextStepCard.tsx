"use client";

import { useMemo } from "react";
import useSWR from "swr";

import NextStepCard from "@app/components/organisms/NextStep/NextStepCard";
import { useRecordNextGymPrompt } from "@app/components/organisms/NextGym/RecordNextGymPrompt";

import { useLocalStorageItem } from "@app/hooks/useLocalStorageItem";

import { MatchType } from "@app/types/match";
import { NextStepResponseType } from "@app/types/next_step";
import { RecordGetByIdResponseType } from "@app/types/record";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";

import { isZeroDate } from "@app/utils/date";
import { writeLocalStorage } from "@app/utils/localStorageStore";
import {
  NEXT_STEP_DISMISSED_KEY,
  addNextStepDismissed,
  parseNextStepDismissed,
  summarizeNextStep,
} from "@app/utils/nextStep";
import { isInCurrentWeekJST, lastWeekValue, weekValueOfJSTDate } from "@app/utils/week";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    method: "GET",
    headers: { Accept: "application/json" },
  });

  if (!res.ok) throw new Error("Failed to fetch");

  return res.json();
}

type Props = {
  record: RecordGetByIdResponseType;
  // 対戦一覧。取得前・取得失敗は null(出さない)
  matches: MatchType[] | null;
  // 「次に試すことを書く」。その対戦の編集を、メモに「次に試すこと：」の行を用意して開く
  onWriteNextTry: (matchId: string) => void;
};

/*
 * 記録の詳細画面に、勝ち越せなかった記録の「次に向けて」を出す(SECOND_WEEK_PLAN.md §6.5 案8)。
 *
 * 出すのは次がすべて揃ったとき。
 *   ・決着した対戦が2戦以上で、勝ちが負け以下(utils/nextStep の summarizeNextStep)
 *   ・案A「次はどこで対戦する？」と同じ場面(後日まとめて入力した記録はすぐ、当日の記録は
 *     「記録を終える」を押したか記録中の窓が過ぎてから)。大会の合間に対戦を足している人には出さない
 *   ・案Aのカードが出ていない(カードは1枚まで。案Aの判定に混ぜないため、案Aを先にする)
 *   ・この記録で × を押していない
 *   ・始めたばかりの本人(API /api/users/next_step が決める)
 */
export default function RecordNextStepCard({ record, matches, onWriteNextTry }: Props) {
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

  const { data } = useSWR<NextStepResponseType>(
    candidate ? `/api/users/next_step?record_id=${encodeURIComponent(record.id)}` : null,
    fetchJson,
    {
      // 一度出したら、タブに戻るたびに取り直して消えたり変わったりしないようにする
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    },
  );

  const show = candidate && !!data && data.show;

  // 環境データの参照週は対戦の詳細(DisplayMatchDetailModal)と同じ。記録の開催日が属する週で、
  // 今週の記録は集計が途中なので先週で代用する。SWR のキーも揃えてあり、取得は共有される
  const week = useMemo(() => {
    const eventDate = !isZeroDate(record.event_date) ? record.event_date : record.created_at;
    if (!eventDate || isInCurrentWeekJST(eventDate)) return lastWeekValue();
    return weekValueOfJSTDate(eventDate) || lastWeekValue();
  }, [record.event_date, record.created_at]);

  const hasSprites = (summary?.opponents ?? []).some((opponent) => opponent.sprites.length > 0);
  const { data: envStat } = useSWR<WeeklyDeckUsageStatType>(
    show && hasSprites ? `/api/deck_meta/weekly_usage?week=${week}` : null,
    fetchJson,
    { revalidateOnFocus: false, dedupingInterval: 5 * 60 * 1000, shouldRetryOnError: false },
  );

  if (!show || summary === null || !data.show) return null;

  return (
    <NextStepCard
      // 表示の計測はカードを置いたときに1回。画面を保ったまま別の記録へ移ったら数え直す
      key={record.id}
      summary={summary}
      deck={data.deck}
      archetypes={data.archetypes}
      envStat={envStat}
      onWriteNextTry={onWriteNextTry}
      onDismiss={() =>
        writeLocalStorage(
          NEXT_STEP_DISMISSED_KEY,
          addNextStepDismissed(dismissedRaw, record.id),
        )
      }
    />
  );
}

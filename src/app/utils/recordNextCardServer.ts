import { MatchGetResponseType, MatchSummaryType } from "@app/types/match";
import { RecordGetByIdResponseType } from "@app/types/record";
import { UserGymGetResponseType } from "@app/types/user_gym";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";
import { todayJSTDateString } from "@app/utils/date";
import { DEFAULT_DECK_USAGE_GROUPING } from "@app/utils/deckUsageGrouping";
import { isNextGymEnabled, isNextStepEnabled } from "@app/utils/featureFlags";
import { getLabArchetypeCatalog } from "@app/utils/labArchetypeServer";
import {
  NEXT_GYM_PROMPT_DISMISSED_COOKIE,
  isNextGymPromptDismissed,
  isNextGymPromptTiming,
} from "@app/utils/nextGym";
import { isNewUserOnServer } from "@app/utils/nextGymServer";
import {
  NEXT_STEP_DISMISSED_COOKIE,
  NEXT_STEP_MIN_DECIDED,
  parseNextStepDismissed,
  summarizeNextStep,
} from "@app/utils/nextStep";
import { getNextStepDeck } from "@app/utils/nextStepServer";
import { needsNextStepEnv, nextStepEnvWeek, nextStepView } from "@app/utils/nextStepView";
import { RECORDING_DISMISSED_COOKIE, isRecordingDismissed } from "@app/utils/recordingNow";
import { getHomeRecordsHead } from "@app/utils/recordingNowServer";
import { RecordNextCard } from "@app/utils/recordSkeletonHint";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";

type Params = {
  userId: string;
  headers: HeadersInit;
  // 本人の記録
  record: RecordGetByIdResponseType;
  // その記録の対戦の集計
  summary: MatchSummaryType;
  // cookie の値(閉じた記録など)を名前で引く
  cookie: (name: string) => string | undefined;
  signal: AbortSignal;
};

/*
 * 記録詳細を URL から直接開いたときの骨格に、「次はどこで対戦する？」「次に向けて」の
 * どちらを置くか。画面(useRecordNextGymPrompt・useRecordNextStep)と2本の API が
 * 決めるのと同じ順・同じ条件で決める。片方を変えたらこちらも合わせること。
 *
 * 出さないなら null。途中で取れなければ例外を投げる(呼び出し側が「分からない」にする)。
 *
 * 大半の記録・利用者には出ないので、往復の少ない条件から順に見て、早く抜ける。
 */
export async function getRecordNextCard({
  userId,
  headers,
  record,
  summary,
  cookie,
  signal,
}: Params): Promise<RecordNextCard> {
  const timing = isNextGymPromptTiming({
    eventDate: record.event_date,
    today: todayJSTDateString(),
    matchCount: summary.total,
    lastMatchAt: summary.last_match_at ?? null,
    finished: isRecordingDismissed(cookie(RECORDING_DISMISSED_COOKIE), record.id),
  });
  if (!timing) return null;

  const asksGym =
    isNextGymEnabled() &&
    !isNextGymPromptDismissed(cookie(NEXT_GYM_PROMPT_DISMISSED_COOKIE), record.id);
  const asksStep =
    isNextStepEnabled() &&
    summary.wins + summary.losses >= NEXT_STEP_MIN_DECIDED &&
    summary.wins <= summary.losses &&
    !parseNextStepDismissed(cookie(NEXT_STEP_DISMISSED_COOKIE)).includes(record.id);
  if (!asksGym && !asksStep) return null;

  const get = <T>(url: string) => fetchUpstream<T>(url, { method: "GET", headers, signal });

  const [isNew, userGyms] = await Promise.all([
    getHomeRecordsHead(userId).then((records) => isNewUserOnServer(userId, records, headers)),
    asksGym ? get<UserGymGetResponseType>(upstreamUrl`/api/v1beta/users/my_gyms`) : null,
  ]);
  if (!isNew) return null;

  if (userGyms && (userGyms.user_gyms ?? []).length === 0) return { kind: "gym" };
  if (!asksStep) return null;

  const [matches, usedDeck, archetypes, envStat] = await Promise.all([
    get<MatchGetResponseType[]>(upstreamUrl`/api/v1beta/records/${record.id}/matches`),
    getNextStepDeck(headers, record),
    getLabArchetypeCatalog(),
    // 順位が取れないときは、実体と同じく順位の行を出さない
    get<WeeklyDeckUsageStatType>(
      upstreamUrl`/api/v1beta/deck_meta/weekly_usage?${new URLSearchParams({
        week: nextStepEnvWeek(record),
        grouping: DEFAULT_DECK_USAGE_GROUPING,
      })}`,
    ).catch(() => undefined),
  ]);
  if (usedDeck.archived) return null;

  const nextStep = summarizeNextStep(matches);
  if (!nextStep.eligible) return null;

  return {
    kind: "step",
    view: nextStepView({
      summary: nextStep,
      deck: usedDeck.deck,
      archetypes,
      envStat: needsNextStepEnv(nextStep) ? envStat : undefined,
    }),
  };
}

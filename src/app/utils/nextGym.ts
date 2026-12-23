import { isHiddenFromOfficialEventSelect } from "@app/components/organisms/Record/officialEventHelpers";
import { OfficialEventType } from "@app/types/official_event";
import { RECORDING_WINDOW_AFTER_MATCH_MS } from "@app/utils/recordingNow";
import { isZeroDate, toJSTDateString } from "@app/utils/date";

/*
 * 「始めた人の2週目」を上げる案(SECOND_WEEK_PLAN.md)の判定をまとめる。
 *
 * Myジムを1週目に登録した人は、翌週も記録する割合が高い(62% 対 21%)。一方、
 * Myジムの案内はホームの中ほどのパネルにしか無く、はじめて記録した直後には出ていなかった。
 * そこで次の2つを出す。
 *   案A … 記録をひと区切りしたところで「次はどこで対戦する？」と聞き、Myジムに登録してもらう
 *         (記録の詳細画面と、ホームの上部)
 *   案B … Myジムを登録した始めたばかりの人に、ホームの上部で「次の対戦」を1件だけ見せる
 *
 * ここはサーバ・クライアントの両方から読むので、ブラウザ専用の処理は置かない。
 */

/*
 * 案Aを × で閉じた記録を覚えておく cookie。値は閉じた記録のID。
 *
 * 「次の記録まで出さない」を、記録IDの一致で表す。次の記録を作れば ID が変わるので、
 * 何もしなくてもまた出る。cookie にするのは、ホームのサーバ描画でも読めるようにするため
 * (閉じたはずのカードが一瞬出てから消えるのを防ぐ。おかえりカードと同じ事情)。
 */
export const NEXT_GYM_PROMPT_DISMISSED_COOKIE = "nextGymPromptDismissed";
// 案を出す期間(登録から28日)より長く持てば足りる
export const NEXT_GYM_PROMPT_DISMISSED_COOKIE_MAX_AGE = 60 * 60 * 24 * 60;

// その記録で案Aを閉じたか。形の違う値は「閉じていない」として扱う
export function isNextGymPromptDismissed(
  cookieValue: string | null | undefined,
  recordId: string,
): boolean {
  return !!cookieValue && cookieValue === recordId;
}

/*
 * 「始めたばかり」とみなす範囲。記録が3件未満か、登録から28日以内。
 *
 * どちらかを満たせば出す。記録の少ない人は登録からの日数によらず「まだ定着していない」側で、
 * 登録して間もない人は記録が3件に達していても、まだ2週目の山を越えていないことがある。
 */
export const NEW_USER_RECORD_LIMIT = 3;
export const NEW_USER_DAYS = 28;

export function isNewUser({
  totalRecords,
  daysSinceSignup,
}: {
  // 全期間の記録件数(3でキャップされていてよい)
  totalRecords: number;
  // 登録からの経過日数。分からなければ undefined(記録件数だけで判定する)
  daysSinceSignup: number | undefined;
}): boolean {
  if (totalRecords < NEW_USER_RECORD_LIMIT) return true;

  return daysSinceSignup !== undefined && daysSinceSignup <= NEW_USER_DAYS;
}

// 登録からの経過日数(切り捨て)。読めない値なら undefined
export function daysSinceSignup(
  createdAt: Date | string | null | undefined,
  now: number = Date.now(),
): number | undefined {
  if (createdAt == null) return undefined;

  const time = new Date(createdAt).getTime();
  if (Number.isNaN(time)) return undefined;

  return Math.floor((now - time) / (24 * 60 * 60 * 1000));
}

/*
 * 「次の予定」を探す期間(今日から2週間)。
 *
 * ジムイベントは週1回の店が多いが、隔週や月1回の店もある。1週間では「予定なし」に
 * なりやすいので2週間取る。上流の上限(31日)より十分短い。
 */
export const NEXT_GYM_EVENT_RANGE_DAYS = 14;

export function nextGymEventRange(now: number = Date.now()): {
  startDate: string;
  endDate: string;
} {
  const dayMs = 24 * 60 * 60 * 1000;

  return {
    startDate: toJSTDateString(new Date(now)),
    endDate: toJSTDateString(new Date(now + (NEXT_GYM_EVENT_RANGE_DAYS - 1) * dayMs)),
  };
}

/*
 * 記録のイベントから「お店」が分かるか。
 *
 * 店舗の付いた公式イベント(ジム・シティリーグ・トレーナーズリーグなど)だけを対象にする。
 * 大型大会(type_id=1)は主催が株式会社ポケモンで、会場は毎回違うので「次もこのお店で」とは言えない。
 */
export function isShopKnownEvent(
  event: Pick<OfficialEventType, "shop_id" | "type_id"> | null | undefined,
): boolean {
  if (!event) return false;

  return event.shop_id > 0 && event.type_id !== 1;
}

/*
 * 年齢で区切った予定(ジュニア・シニアリーグ、小学生以下)か。
 *
 * 同じお店・同じ日に、年齢を区切った回と区切らない回が並ぶことが多い(ジムバトルと
 * 「ジムバトル／小学生以下」、トレーナーズリーグのオープンとジュニアなど)。記録を付けている
 * 人の大半は区切らない回に出るので、「次」には区切らない回を挙げる。
 */
const YOUTH_ONLY_PATTERN = /ジュニア|シニア|小学生/;

function isYouthOnlyEvent(
  event: Pick<OfficialEventType, "title"> & Partial<Pick<OfficialEventType, "league_title">>,
): boolean {
  return YOUTH_ONLY_PATTERN.test(event.title) || YOUTH_ONLY_PATTERN.test(event.league_title ?? "");
}

/*
 * 「次の対戦」に挙げてよい予定か。
 *
 * お店の予定には対戦しないものも混ざる。多いのは初心者向けの「ポケモンカードゲーム教室」で、
 * ポケモンセンターなどでは対戦のイベントより教室のほうが早い時刻に並ぶ。対戦を記録した人に
 * 「次の教室」を見せても次の対戦にはならないので外す。年齢で区切った回(isYouthOnlyEvent)と、
 * 記録作成で選べないイベント(ジャッジの募集・テスト用など)も外す。
 */
export function isNextBattleCandidate(
  event: Pick<OfficialEventType, "title" | "type_id"> &
    Partial<Pick<OfficialEventType, "league_title">>,
): boolean {
  if (event.title.includes("教室")) return false;
  if (isYouthOnlyEvent(event)) return false;

  return !isHiddenFromOfficialEventSelect(event);
}

/*
 * 予定の一覧から「次の対戦」を1件選ぶ。一覧は開催日時の昇順(上流の並び)を前提にする。
 *
 * 対戦しない予定(教室など。isNextBattleCandidate)は候補にしない。
 *
 *   excludeIds          … 除くイベント(記録したイベントそのもの・記録済みのイベント)
 *   includeStartedToday … 今日すでに始まった予定も候補に入れるか
 *     案A(記録した直後の「次」)では入れない。今日の大会を記録し終えた人に、
 *     同じ日のもう始まった予定を「次」として見せても行けない。
 *     案B(ホームの「次の対戦」)では入れる。当日は「今日の対戦を記録する」に変わるので、
 *     始まったあとに開いた人こそ記録に入ってほしい。
 */
export function pickNextEvent<
  T extends Pick<OfficialEventType, "id" | "date" | "started_at" | "title" | "type_id"> &
    Partial<Pick<OfficialEventType, "league_title">>,
>(
  events: readonly T[],
  {
    excludeIds = [],
    today,
    now = Date.now(),
    includeStartedToday,
  }: {
    excludeIds?: readonly number[];
    today: string;
    now?: number;
    includeStartedToday: boolean;
  },
): T | null {
  const excluded = new Set(excludeIds);

  for (const event of events) {
    if (excluded.has(event.id)) continue;
    if (!isNextBattleCandidate(event)) continue;

    const date = toJSTDateString(event.date);
    if (date < today) continue;

    if (date === today && !includeStartedToday) {
      // 開始時刻の無い予定は、始まったかどうか分からないので「次」に挙げない
      if (event.started_at == null || isZeroDate(event.started_at)) continue;
      if (new Date(event.started_at).getTime() <= now) continue;
    }

    return event;
  }

  return null;
}

// その予定が今日(JST)か
export function isEventToday(event: Pick<OfficialEventType, "date">, today: string): boolean {
  return toJSTDateString(event.date) === today;
}

/*
 * 記録の詳細画面で、案Aを出してよい場面か(SECOND_WEEK_PLAN.md 案A「出すタイミング」)。
 *
 * 大会の合間に対戦を足している人には出さない。記録のイベント日で分ける:
 *   ・昨日以前(後日まとめて入力) … 対戦結果を1つ以上入れた時点から
 *   ・今日(当日の記録)           … 「記録を終える」を押したか、最後の対戦から
 *                                  記録中の窓(6時間)が過ぎたとき。どちらもホームの
 *                                  「記録中」の表示が消えた状態で、そこで「次」を聞く
 *   ・未来(予定を先に作った)     … 出さない
 *
 * 当日に「記録を終える」を押さずに帰った人も、翌日以降に開けば昨日以前の側に入る。
 */
export function isNextGymPromptTiming({
  eventDate,
  today,
  matchCount,
  lastMatchAt,
  finished,
  now = Date.now(),
}: {
  // 記録のイベント日(API の生の値)。未設定なら出さない
  eventDate: string | null | undefined;
  today: string;
  matchCount: number;
  // 最後の対戦を入れた時刻(実時刻)。対戦が無ければ null
  lastMatchAt: string | null;
  // 「記録を終える」を押したか
  finished: boolean;
  now?: number;
}): boolean {
  if (!eventDate || isZeroDate(eventDate)) return false;
  if (matchCount <= 0) return false;

  const date = toJSTDateString(eventDate);
  if (date > today) return false;
  if (date < today) return true;

  if (finished) return true;
  if (!lastMatchAt) return false;

  const time = new Date(lastMatchAt).getTime();
  if (Number.isNaN(time)) return false;

  return now - time > RECORDING_WINDOW_AFTER_MATCH_MS;
}

/*
 * 予定の日付を「12/26(土)」の形にする(カードは1行に収めたいので年は出さない)。
 */
const JST_MONTH_DAY_WEEKDAY = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "numeric",
  day: "numeric",
  weekday: "short",
});

export function formatNextEventDate(value: Date | string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = JST_MONTH_DAY_WEEKDAY.formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";

  return `${pick("month")}/${pick("day")}(${pick("weekday")})`;
}

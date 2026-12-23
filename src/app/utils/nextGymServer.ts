import { OfficialEventGetByIdResponseType, OfficialEventType } from "@app/types/official_event";
import { RecordGetByIdResponseType } from "@app/types/record";
import { ShopType } from "@app/types/shop";
import { UserType } from "@app/types/user";
import { UserGymOfficialEventGetResponseType } from "@app/types/user_gym";
import { isZeroDate, toJSTDateString } from "@app/utils/date";
import {
  NEW_USER_RECORD_LIMIT,
  daysSinceSignup,
  isEventToday,
  isNewUser,
  isNextGymPromptDismissed,
  isShopKnownEvent,
  nextGymEventRange,
  pickNextEvent,
} from "@app/utils/nextGym";
import { getHomeRecordsHead } from "@app/utils/recordingNowServer";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";

/*
 * 案A「次はどこで対戦する？」(SECOND_WEEK_PLAN.md)に出す中身を、サーバ側で組み立てる。
 * 出す・出さないの判定は呼び出し側(ホーム・記録の詳細画面の API)が持つ。
 */

// 1本の上限。ここで固まるとホームの応答ごと遅れるので、諦めて「お店が分からない」形で出す
const FETCH_TIMEOUT_MS = 2500;

export type NextGymPromptShopType = Pick<ShopType, "id" | "name">;

export type NextGymPromptType = {
  // どの記録を受けた案内か。× で閉じたときにこのIDを覚える(次の記録まで出さない)
  recordId: string;
  // 記録のイベントから分かったお店。自由形式・Tonamel・大型大会や、取得に失敗したときは null
  shop: NextGymPromptShopType | null;
  // そのお店の次の予定(2週間以内)。無ければ null
  nextEvent: OfficialEventType | null;
};

// 店舗を指定した予定の一覧(上流 GET /shops/:id/official_events)
type ShopOfficialEventGetResponseType = {
  start_date: string;
  end_date: string;
  shop: ShopType;
  count: number;
  official_events: OfficialEventType[];
};

async function getOptional<T>(label: string, url: string): Promise<T | null> {
  try {
    return await fetchUpstream<T>(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (error) {
    console.error(`failed to fetch ${label} for the next gym prompt`, error);
    return null;
  }
}

/*
 * 記録から「お店」と「そのお店の次の予定」を引く。
 *
 * 公式イベントも店舗の予定も公開情報なので、利用者のトークンは載せない。
 * どちらかが取れなくても例外にはせず、分かったところまでで返す(カードは「よく行くお店は
 * どこ？」の形で出せる)。
 */
export async function getNextGymPrompt(
  record: Pick<RecordGetByIdResponseType, "id" | "official_event_id">,
  now: number = Date.now(),
): Promise<NextGymPromptType> {
  const empty: NextGymPromptType = { recordId: record.id, shop: null, nextEvent: null };

  if (!record.official_event_id) return empty;

  const event = await getOptional<OfficialEventGetByIdResponseType>(
    "official event",
    upstreamUrl`/api/v1beta/official_events/${record.official_event_id}`,
  );
  if (!event || !isShopKnownEvent(event)) return empty;

  const { startDate, endDate } = nextGymEventRange(now);
  const query = new URLSearchParams({ start_date: startDate, end_date: endDate });
  const res = await getOptional<ShopOfficialEventGetResponseType>(
    "shop official events",
    upstreamUrl`/api/v1beta/shops/${event.shop_id}/official_events?${query}`,
  );

  const shop: NextGymPromptShopType = {
    id: event.shop_id,
    // 店舗マスタの名前を優先する(イベント側の店舗名は取り込んだ時点のもの)
    name: res?.shop?.name || event.shop_name,
  };

  const today = toJSTDateString(new Date(now));
  // 今日の大会を記録し終えた人には、同じ日のもう1回ではなく、別の日の予定を「次」として見せる
  // (ホームの「次の対戦」と同じ考え。decideHomeNextGym)
  const recordedToday = isEventToday(event, today);
  const candidates = (res?.official_events ?? []).filter(
    (candidate) => !recordedToday || !isEventToday(candidate, today),
  );

  const nextEvent = res
    ? pickNextEvent(candidates, {
        excludeIds: [event.id],
        today,
        now,
        includeStartedToday: false,
      })
    : null;

  return { recordId: record.id, shop, nextEvent };
}

/*
 * その人が「始めたばかり」(記録が3件未満か、登録から28日以内。utils/nextGym の isNewUser)か。
 * 記録の詳細画面の案内(案A・「次に向けて」)が、出す相手を決めるのに使う。
 *
 * records は記録一覧の先頭(getHomeRecordsHead)。取れていなければ判定できないので
 * 「始めたばかりではない」として扱う(誤表示より非表示)。
 * 登録からの日数は、記録が3件以上の人だけ引く(3件未満なら日数によらず始めたばかり)。
 */
export async function isNewUserOnServer(
  userId: string,
  records: readonly unknown[] | null,
  headers: HeadersInit,
): Promise<boolean> {
  if (!records) return false;

  let days: number | undefined;
  if (records.length >= NEW_USER_RECORD_LIMIT) {
    const user = await fetchUpstream<UserType>(upstreamUrl`/api/v1beta/users/${userId}`, {
      method: "GET",
      headers,
    }).catch(() => null);
    days = daysSinceSignup(user?.created_at);
  }

  return isNewUser({ totalRecords: records.length, daysSinceSignup: days });
}

export type HomeNextGymType =
  // 案B「次の対戦」(Myジムを登録している人)
  | { kind: "battle"; event: OfficialEventType | null; isToday: boolean }
  // 案A「次はどこで対戦する？」の短い版(Myジムが未登録の人)
  | { kind: "prompt"; prompt: NextGymPromptType };

/*
 * ホームの上部(記録中カードの場所)に、案A・案Bのどちらを出すか。出さないなら null。
 *
 * 出すのは始めたばかりの人(記録1〜2件か、登録から28日以内)だけ。記録0件の人には
 * 「最初の記録」の案内が、休眠している人にはおかえりカードが、記録中の人には記録中カードが
 * 出るので、そのときは出さない。
 *
 * Myジムの登録の有無と予定は、Myジムのパネルの初期値としてすでに取ってある(myGymEvents。
 * 取れなかったときは undefined で、判定できないので出さない)。
 */
export async function decideHomeNextGym({
  userId,
  totalRecords,
  daysSinceSignup,
  recordingNow,
  winback,
  myGymEvents,
  dismissed,
  now = Date.now(),
}: {
  userId: string;
  // 全期間の記録件数(0〜3にキャップ)。取れなければ null
  totalRecords: number | null;
  daysSinceSignup: number | undefined;
  // 記録中カード・おかえりカードを出すか
  recordingNow: boolean;
  winback: boolean;
  myGymEvents: UserGymOfficialEventGetResponseType | undefined;
  // 案Aを × で閉じた記録のID(cookie)
  dismissed: string | null | undefined;
  now?: number;
}): Promise<HomeNextGymType | null> {
  if (totalRecords === null || totalRecords === 0) return null;
  if (recordingNow || winback) return null;
  if (!isNewUser({ totalRecords, daysSinceSignup })) return null;
  if (!myGymEvents) return null;

  const records = await getHomeRecordsHead(userId);
  if (!records) return null;

  const today = toJSTDateString(new Date(now));

  if ((myGymEvents.user_gyms ?? []).length > 0) {
    // 記録済みのイベントは「次」に挙げない(今日のジムをもう記録した人に「今日の対戦を記録する」と出さない)
    const recordedIds = records
      .map((record) => record.data.official_event_id)
      .filter((id) => id > 0);

    // 今日すでに記録した人(大会を終えた人)には、同じ日のもう1回を「今日の対戦」として勧めず、
    // 翌日以降の予定を見せる
    const recordedToday = records.some((record) => {
      const eventDate = record.data.event_date;
      return !!eventDate && !isZeroDate(eventDate) && toJSTDateString(eventDate) === today;
    });
    const candidates = (myGymEvents.official_events ?? []).filter(
      (event) => !recordedToday || !isEventToday(event, today),
    );

    const event = pickNextEvent(candidates, {
      excludeIds: recordedIds,
      today,
      now,
      includeStartedToday: true,
    });

    return { kind: "battle", event, isToday: event !== null && isEventToday(event, today) };
  }

  // 最新の記録(予定を先に作った未来日の記録は除く)を受けて「次」を聞く。
  // 一覧は event_date の新しい順なので、今日以前の最初の1件がそれにあたる
  const latest = records.find((record) => {
    const eventDate = record.data.event_date;
    return !!eventDate && !isZeroDate(eventDate) && toJSTDateString(eventDate) <= today;
  });
  if (!latest) return null;
  if (isNextGymPromptDismissed(dismissed, latest.data.id)) return null;

  return { kind: "prompt", prompt: await getNextGymPrompt(latest.data, now) };
}

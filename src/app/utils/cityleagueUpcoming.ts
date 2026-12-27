import { OfficialEventType } from "@app/types/official_event";
import { diffInDays, formatJSTDateWithWeekday, formatJSTTime, toJSTDateString } from "@app/utils/date";

/*
 * 結果がまだ載っていないシティリーグ(開催前・当日・開催直後)の個別ページの中身。
 *
 * 以前は、結果の無い大会の個別ページ(/cityleague_results/[id])は「ページが見つかりません」だった。
 * 検索エンジンがその URL を知るのは結果が載ってからで、開催日の 0 時から Googlebot が初めて中身を
 * 取るまで中央 1.0〜2.0 日、検索から人が初めて来るまで中央 3.4〜8.0 日かかっていた
 * (2026-12 の土日 6 日ぶんの本番ログ)。大会の予定は公式の発表どおり数か月先まで分かっているので、
 * 開催前から同じ URL で開催情報を出し、結果が載ったらそのまま結果のページに切り替わるようにする。
 *
 * ここには取得を伴わない純粋な関数だけを置く(骨格もブラウザで使う)。
 */

// 公式イベント種別のうち「シティリーグ」を指す ID
export const OFFICIAL_EVENT_TYPE_ID_CITYLEAGUE = 2;

/*
 * 開催日からこの日数を過ぎても結果が載らない大会は、今までどおり「無い」ものとして扱う。
 *
 * 結果はふつう開催日の夜から翌日に載る(2026-10-01〜12-27 の 937 大会のうち、結果が載らないまま
 * なのは 2 大会)。載らないままの大会に「結果は準備中です」と出し続けないための区切り。
 */
export const CITYLEAGUE_PENDING_DAYS = 7;

/*
 * 大会がいまどの段階か。
 *   - scheduled: 開催日が明日以降
 *   - today    : 今日が開催日(結果はまだ)
 *   - held     : 開催日を過ぎた、または結果は届いたがまだ出していない(デッキ分類待ち)
 */
export type CityleagueUpcomingStatus = "scheduled" | "today" | "held";

// ページに出す中身。骨格の手がかりとしてブラウザへも渡すので、表示に使う項目だけを持つ
export type CityleagueUpcomingInfo = {
  id: number;
  status: CityleagueUpcomingStatus;
  title: string;
  shop_name: string;
  address: string;
  prefecture_name: string;
  league_title: string;
  environment_title: string;
  regulation_title: string;
  standard_regulation_marks: string;
  // 定員。分からなければ 0
  capacity: number;
  // 開催日("YYYY-MM-DD"。記録の作成へ渡す)
  dateParam: string;
  // 開催日の表示(「2027年1月9日(土)」)
  dateText: string;
  // 開始時刻(「10:00」)。分からなければ空文字
  startTime: string;
};

export function isCityleagueEvent(event: Pick<OfficialEventType, "type_id">): boolean {
  return event.type_id === OFFICIAL_EVENT_TYPE_ID_CITYLEAGUE;
}

// 結果が無くても個別ページを出す期間か(開催前〜開催日の CITYLEAGUE_PENDING_DAYS 日後)
export function isWithinCityleaguePendingWindow(dateString: string, today: string): boolean {
  return diffInDays(dateString, today) <= CITYLEAGUE_PENDING_DAYS;
}

export function cityleagueUpcomingStatus(
  dateString: string,
  today: string,
): CityleagueUpcomingStatus {
  if (dateString > today) return "scheduled";

  return dateString === today ? "today" : "held";
}

/*
 * 結果を出せない大会の、代わりに出す中身。出さない大会(シティリーグでない・開催日から日が
 * 経ちすぎた・開催日が読めない)は undefined(呼び出し側は今までどおり 404 にする)。
 *
 * resultsHidden: 結果は届いているが、まだ出していない(デッキ分類待ち)。開催日が今日でも「結果待ち」にする。
 */
export function toCityleagueUpcoming(
  event: OfficialEventType,
  today: string,
  { resultsHidden = false }: { resultsHidden?: boolean } = {},
): CityleagueUpcomingInfo | undefined {
  if (!isCityleagueEvent(event)) return undefined;
  if (Number.isNaN(new Date(event.date).getTime())) return undefined;

  const dateParam = toJSTDateString(event.date);
  if (!isWithinCityleaguePendingWindow(dateParam, today)) return undefined;

  return {
    id: event.id,
    status: resultsHidden ? "held" : cityleagueUpcomingStatus(dateParam, today),
    title: event.title,
    shop_name: event.shop_name,
    address: event.address ?? "",
    prefecture_name: event.prefecture_name,
    league_title: event.league_title,
    environment_title: event.environment_title,
    regulation_title: event.regulation_title ?? "",
    standard_regulation_marks: event.standard_regulation_marks ?? "",
    capacity: event.capacity > 0 ? event.capacity : 0,
    dateParam,
    dateText: formatJSTDateWithWeekday(event.date),
    startTime: formatJSTTime(event.started_at),
  };
}

// 状態を一言で(チップに出す)
export const CITYLEAGUE_UPCOMING_STATUS_LABEL: Record<CityleagueUpcomingStatus, string> = {
  scheduled: "開催予定",
  today: "本日開催",
  held: "結果待ち",
};

// 題名に入れる開催日(「1/9」)
function monthDay(dateParam: string): string {
  const [, month, day] = dateParam.split("-");

  return `${Number(month)}/${Number(day)}`;
}

/*
 * タブの題名(検索結果の見出しにもなる)。
 *
 * 結果のページ(cityleagueResultTitle)と同じく、大会名・月日・店舗名(都道府県)の順に置く。
 * 結果が載ると題名は「… 優勝は◯◯｜…」に変わるので、ここでは結果があるようには書かない。
 */
export function cityleagueUpcomingTitle(upcoming: CityleagueUpcomingInfo): string {
  const place = `${monthDay(upcoming.dateParam)} ${upcoming.shop_name}(${upcoming.prefecture_name})`;

  return upcoming.status === "held"
    ? `${upcoming.title} ${place} 結果は準備中`
    : `${upcoming.title} ${place} 開催情報`;
}

// 見出しの下に出す一文と、description の書き出し。会場・日付が入るので大会ごとに変わる
export function cityleagueUpcomingSummary(upcoming: CityleagueUpcomingInfo): string {
  const where = `${upcoming.prefecture_name}の${upcoming.shop_name}`;
  // 先の大会は対戦環境がまだ決まっていない(名前が空で届く)。そのときは環境の部分を書かない
  const environment = upcoming.environment_title ? ` / 環境『${upcoming.environment_title}』` : "";
  const what = `${upcoming.title}（${upcoming.league_title}リーグ${environment}）`;

  switch (upcoming.status) {
    case "scheduled":
      return (
        `${upcoming.dateText}に${where}で開催される${what}の開催情報です。` +
        `結果（優勝からベスト16までの入賞デッキ）は、開催後にこのページに掲載します。`
      );
    case "today":
      return (
        `本日（${upcoming.dateText}）、${where}で開催される${what}の開催情報です。` +
        `結果（優勝からベスト16までの入賞デッキ）は、公式の発表が出しだい、このページに掲載します。`
      );
    case "held":
      return (
        `${upcoming.dateText}に${where}で開催された${what}のページです。` +
        `結果（優勝からベスト16までの入賞デッキ）は、公式の発表が出しだい、このページに掲載します。`
      );
  }
}

// 検索結果に出る説明文。開始時刻・定員が分かれば入れる
export function cityleagueUpcomingDescription(upcoming: CityleagueUpcomingInfo): string {
  const facts = [
    upcoming.startTime ? `開始 ${upcoming.startTime}` : "",
    upcoming.capacity ? `定員 ${upcoming.capacity}名` : "",
    upcoming.address ? `会場は${upcoming.address}` : "",
  ].filter((fact) => fact !== "");

  return cityleagueUpcomingSummary(upcoming) + (facts.length > 0 ? `${facts.join("、")}。` : "");
}

// 開催情報の表の行。値の無い行は出さない
export function cityleagueUpcomingFacts(
  upcoming: CityleagueUpcomingInfo,
): { label: string; value: string }[] {
  const regulation = [
    upcoming.regulation_title,
    upcoming.standard_regulation_marks ? `（${upcoming.standard_regulation_marks}）` : "",
  ].join("");

  return [
    { label: "開催日", value: upcoming.dateText },
    { label: "開始", value: upcoming.startTime },
    // 公式の「会場」の欄(venue)は使わない。住所の書き直しや「時間に間に合うように…」のような
    // 連絡事項が入っていて、会場の名前ではない(2026-12-28 の 971 大会のうち 142 大会に値がある)
    { label: "会場", value: upcoming.shop_name },
    { label: "住所", value: upcoming.address },
    { label: "リーグ", value: `${upcoming.league_title}リーグ` },
    { label: "定員", value: upcoming.capacity ? `${upcoming.capacity}名` : "" },
    { label: "レギュレーション", value: regulation },
    {
      label: "対戦環境",
      value: upcoming.environment_title ? `『${upcoming.environment_title}』` : "",
    },
  ].filter((fact) => fact.value !== "");
}

// この大会の記録を作成する画面(ログイン中の人向け)。公式イベントのタブで、この大会が選ばれた状態で開く
export function cityleagueUpcomingRecordCreatePath(
  upcoming: Pick<CityleagueUpcomingInfo, "id" | "dateParam">,
): string {
  return `/records/create?official_event_id=${upcoming.id}&event_date=${upcoming.dateParam}`;
}

// 開催予定の一覧のパス
export const CITYLEAGUE_UPCOMING_PATH = "/cityleague_results/upcoming";

/*
 * 開催予定の一覧とサイトマップに載せるのは、この日数だけ先の大会まで。
 *
 * 公式の予定は 2〜3 か月先まで出ていて(2026-12-28 時点で 971 大会)、全部を 1 ページに並べると
 * HTML が 2MB 近くになる(Googlebot が読むのは 2MB まで)。5 週間ぶん(同じ時点で約 450 大会)に絞る。
 * 先の大会も日が進めば入ってくるので、どの大会も開催の 5 週間前には一覧とサイトマップに載る。
 * それより先の大会の個別ページも、開けば開催情報は出る(載せていないだけ)。
 */
export const CITYLEAGUE_UPCOMING_LIST_DAYS = 35;

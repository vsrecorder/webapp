import { OfficialEventType } from "@app/types/official_event";
import { formatJSTDateWithWeekday, formatJSTTime, toJSTDateString } from "@app/utils/date";

/*
 * 開催予定のシティリーグの一覧(/cityleague_results/upcoming)の並べ方。取得を伴わない純粋な関数だけを置く。
 */

export type CityleagueUpcomingRow = {
  id: number;
  shopName: string;
  // 店舗名の下に添える行(都道府県 / リーグ / 開始時刻)
  detail: string;
};

export type CityleagueUpcomingDateGroup = {
  // "YYYY-MM-DD"。見出しへ飛ぶ先の id にも使う
  dateParam: string;
  // 「2027年1月9日(土)」
  dateText: string;
  rows: CityleagueUpcomingRow[];
};

// 開催日ごとにまとめる。日付は早い順、同じ日の中は北から南(都道府県の番号順)、同じ県は ID 順
export function groupCityleagueUpcomingByDate(
  events: OfficialEventType[],
): CityleagueUpcomingDateGroup[] {
  const groups = new Map<string, { dateText: string; events: OfficialEventType[] }>();

  for (const event of events) {
    const dateParam = toJSTDateString(event.date);
    const group = groups.get(dateParam) ?? {
      dateText: formatJSTDateWithWeekday(event.date),
      events: [],
    };
    group.events.push(event);
    groups.set(dateParam, group);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateParam, group]) => ({
      dateParam,
      dateText: group.dateText,
      rows: group.events
        .sort((a, b) => a.prefecture_id - b.prefecture_id || a.id - b.id)
        .map((event) => {
          const startTime = formatJSTTime(event.started_at);

          return {
            id: event.id,
            shopName: event.shop_name,
            detail: [
              event.prefecture_name,
              `${event.league_title}リーグ`,
              startTime ? `${startTime}〜` : "",
            ]
              .filter((text) => text !== "")
              .join(" / "),
          };
        }),
    }));
}

// 見出しへ飛ぶ先の id
export function cityleagueUpcomingDateAnchor(dateParam: string): string {
  return `d-${dateParam}`;
}

// 「1/9(土)」。日付の索引に並べる短い表示
export function cityleagueUpcomingShortDate(dateParam: string, dateText: string): string {
  const [, month, day] = dateParam.split("-");
  const weekday = /\((.)\)$/.exec(dateText)?.[1];

  return `${Number(month)}/${Number(day)}${weekday ? `(${weekday})` : ""}`;
}

// 題名の下の説明と description。件数と期間が入るので、日が進むと変わる
export function cityleagueUpcomingListDescription(groups: CityleagueUpcomingDateGroup[]): string {
  const count = groups.reduce((sum, group) => sum + group.rows.length, 0);
  if (count === 0) {
    return "これから開催されるシティリーグの日程と会場の一覧です。現在、発表されている開催予定はありません。";
  }

  const first = groups[0].dateText;
  const last = groups[groups.length - 1].dateText;
  const range = first === last ? first : `${first}から${last}まで`;

  return `これから開催されるシティリーグの日程と会場の一覧です。${range}の${count}大会を、開催日ごとに掲載しています（5週間先まで）。各大会のページには、開催後に優勝からベスト16までの入賞デッキを掲載します。`;
}

import Link from "next/link";

import { LuChevronRight } from "react-icons/lu";

import CityleagueEventLinkMemory from "@app/components/organisms/Cityleague/CityleagueEventLinkMemory";

import { CityleagueWinnerType } from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import { formatEventDate } from "@app/utils/cityleague";
import { toDateParam } from "@app/utils/cityleagueDate";
import { PackedCityleagueDates } from "@app/utils/cityleagueDateSkeletonHint";
import { packCityleagueEvents } from "@app/utils/cityleagueResultSkeletonHint";

type Props = {
  events: OfficialEventType[];
  // イベントIDごとの優勝者。渡された行にだけ「優勝：…」を添える。
  // 店舗名の羅列だけでは「何のデッキが勝ったか」がハブに一文字も載らないため。
  winners?: Record<number, CityleagueWinnerType>;
  // 日付見出しに開催日ページへのリンクを出すか。開催日ページ自身では自分へのリンクになるので出さない
  showDateLink?: boolean;
  // 開催日ページの骨格へ引き継ぐ、開催日ごとの大会数など(getCityleagueDateHints)
  dateHints?: PackedCityleagueDates;
};

// 「優勝：」の後ろに続ける文言。個別ページ末尾の関連する大会(CityleagueRelatedSection)も同じ形で出す
export function formatCityleagueWinner(winner: CityleagueWinnerType): string {
  // 選手名の取り込みが遅れている優勝者は、デッキの呼び名だけで出す(「（選手）」と書かない)
  if (!winner.playerName) return winner.deckName;

  return winner.deckName
    ? `${winner.deckName}（${winner.playerName}選手）`
    : `${winner.playerName}選手`;
}

// 1ページに最大700件ほど並ぶため、HeroUI ではなく素のリンクで描画してJSの負荷を抑える。
// サーバコンポーネントのままにすることで、リンクがそのままHTMLに載りクローラから辿れる。
export default function CityleagueEventLinkList({
  events,
  winners,
  showDateLink = true,
  dateHints,
}: Props) {
  if (events.length === 0) {
    return (
      <p className="py-10 text-center text-small text-default-400">
        この期間に結果が登録されたシティリーグはありません。
      </p>
    );
  }

  // 開催日ごとに区切る。同じ日付が何十件も繰り返されるのを避け、一覧としても読みやすくする。
  // キーは開催日ページの URL にも使う暦日("YYYY-MM-DD")
  const groups = new Map<string, OfficialEventType[]>();
  for (const event of events) {
    const key = toDateParam(event.date);
    const list = groups.get(key) ?? [];
    list.push(event);
    groups.set(key, list);
  }

  return (
    <CityleagueEventLinkMemory
      events={packCityleagueEvents(events)}
      dates={dateHints}
      className="flex flex-col gap-5"
    >
      {[...groups.entries()].map(([dateParam, eventsOfDate]) => (
        <section key={dateParam} className="flex flex-col gap-1.5">
          {/* 日付・件数・リンクは、どれも途中で折らない。幅 360px では3つが1行に入りきらず、
              「2026年12月26／日」「21／件」「…まとめて見／る」と全部が割れていた。
              375px 未満ではリンクの「この日の」を省いて1行に収め(読み上げは aria-label で
              全文のまま)、それでも入らなければリンクだけ次の行の右端へ落とす。
              骨格(CityleagueEventListSkeleton)も同じ組み方にしてある。 */}
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-0.5">
            <h2 className="font-bold text-small text-default-700 whitespace-nowrap">
              {formatEventDate(eventsOfDate[0].date)}
            </h2>
            <span className="text-tiny text-default-400 whitespace-nowrap">
              {eventsOfDate.length}件
            </span>
            {/* その日の会場をまとめて見られる開催日ページへ */}
            {showDateLink && (
              <Link
                href={`/cityleague_results/dates/${dateParam}`}
                aria-label="この日の結果をまとめて見る"
                className="ml-auto flex items-center gap-0.5 text-tiny font-bold text-primary whitespace-nowrap"
              >
                <span>
                  <span className="max-[374px]:hidden">この日の</span>結果をまとめて見る
                </span>
                <LuChevronRight />
              </Link>
            )}
          </div>

          <ul className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1">
            {eventsOfDate.map((event) => (
              <li key={event.id}>
                <Link
                  href={`/cityleague_results/${event.id}`}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-default-50"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-bold text-small">
                      {event.shop_name}
                    </span>
                    <span className="text-tiny text-default-400">
                      {event.league_title}リーグ / {event.prefecture_name}
                    </span>
                    {winners?.[event.id] && (
                      <span className="truncate text-tiny text-default-500">
                        優勝：{formatCityleagueWinner(winners[event.id])}
                      </span>
                    )}
                  </span>
                  <LuChevronRight className="shrink-0 text-default-300" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </CityleagueEventLinkMemory>
  );
}

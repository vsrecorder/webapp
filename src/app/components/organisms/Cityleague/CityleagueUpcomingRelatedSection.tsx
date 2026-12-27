import Link from "next/link";

import { LuChevronRight, LuStore } from "react-icons/lu";

import { OfficialEventType } from "@app/types/official_event";
import {
  formatEventDate,
  getAllCityleagueEventRefs,
  getOfficialEventsByTerm,
  monthKeyToTerm,
  toMonthKey,
} from "@app/utils/cityleague";
import { formatMonthKey } from "@app/utils/cityleagueDate";
import { pickRelatedCityleagueEvents } from "@app/utils/cityleagueRelated";
import { cityleagueShopPath } from "@app/utils/cityleagueShop";
import { getCityleagueShops } from "@app/utils/cityleagueShopServer";
import { isWithinCityleaguePendingWindow } from "@app/utils/cityleagueUpcoming";
import { toJSTDateString, todayJSTDateString } from "@app/utils/date";

type Props = {
  event: OfficialEventType;
};

/*
 * 結果がまだ載っていない大会のページの末尾に並べる、近い大会へのリンク。
 *
 * 結果のページの関連リンク(CityleagueRelatedSection)と同じ選び方(同じ日のほかの会場・同じ月の
 * 同じ都道府県。utils/cityleagueRelated)で、結果の有無によらず選ぶ。開催前の大会どうしを
 * 横につなぐものが無いと、個別ページへ行く道が開催予定の一覧とサイトマップだけになる。
 *
 * 並べるのは、個別ページが出る大会だけ(結果が載っている、または開催前〜開催直後)。
 * 開催日から日が経っても結果が載らなかった大会は 404 なので外す。
 */
export default async function CityleagueUpcomingRelatedSection({ event }: Props) {
  const monthKey = toMonthKey(event.date);
  const monthTerm = monthKeyToTerm(monthKey);
  if (!monthTerm) return null;

  // 関連リンクは本文の付随物なので、取得に失敗してもページ本体は出す
  const [monthEvents, eventRefs, shops] = await Promise.all([
    getOfficialEventsByTerm(monthTerm.fromDate, monthTerm.toDate).catch(() => []),
    getAllCityleagueEventRefs().catch(() => []),
    getCityleagueShops().catch(() => []),
  ]);

  // この店舗(会場)でこれまでに開かれた大会の一覧。店舗のページがあるのは、結果のある大会を
  // 開いたことのある店舗だけ(初めて開催する店舗には出さない)
  const hasShopPage = shops.some((shop) => shop.shop_id === event.shop_id);

  const today = todayJSTDateString();
  const idsWithResults = new Set(eventRefs.map((ref) => ref.id));
  const linkable = monthEvents.filter(
    (other) =>
      idsWithResults.has(other.id) ||
      isWithinCityleaguePendingWindow(toJSTDateString(other.date), today),
  );

  const { sameDate, samePrefecture } = pickRelatedCityleagueEvents(event, linkable);
  if (sameDate.length === 0 && samePrefecture.length === 0 && !hasShopPage) return null;

  return (
    <section className="flex flex-col gap-4 pt-3 pb-2">
      {hasShopPage && (
        <div className="flex flex-col gap-2">
          <h2 className="px-0.5 font-bold text-small text-default-700">
            この会場のこれまでの結果
          </h2>
          <nav className="flex flex-col items-start gap-2">
            <Link
              href={cityleagueShopPath(event.shop_id)}
              className="flex max-w-full items-center gap-1 rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
            >
              <LuStore className="h-3 w-3 shrink-0 text-primary" />
              <span className="truncate">{event.shop_name}の結果</span>
            </Link>
          </nav>
        </div>
      )}

      <RelatedEventList
        title={`${formatEventDate(event.date)}開催の他のシティリーグ`}
        events={sameDate}
        // 開催日は見出しにあるので、行では繰り返さない
        describe={(related) => `${related.league_title}リーグ / ${related.prefecture_name}`}
      />

      <RelatedEventList
        title={`${formatMonthKey(monthKey)}に${event.prefecture_name}で開催のシティリーグ`}
        events={samePrefecture}
        // 都道府県は見出しにあるので、行では繰り返さない
        describe={(related) => `${formatEventDate(related.date)} / ${related.league_title}リーグ`}
      />
    </section>
  );
}

// 見出し + 個別ページへのリンク。1件も無ければ見出しごと出さない
function RelatedEventList({
  title,
  events,
  describe,
}: {
  title: string;
  events: OfficialEventType[];
  describe: (event: OfficialEventType) => string;
}) {
  if (events.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      <h2 className="px-0.5 font-bold text-small text-default-700">{title}</h2>

      <ul className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1">
        {events.map((related) => (
          <li key={related.id}>
            <Link
              href={`/cityleague_results/${related.id}`}
              className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-default-50"
            >
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate font-bold text-small">{related.shop_name}</span>
                <span className="text-tiny text-default-400">{describe(related)}</span>
              </span>
              <LuChevronRight className="shrink-0 text-default-300" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

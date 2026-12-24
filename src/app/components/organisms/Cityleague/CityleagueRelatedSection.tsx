import Link from "next/link";

import { LuCalendar, LuCalendarDays, LuChevronRight, LuLayers, LuTrophy } from "react-icons/lu";

import CityleagueEventLinkMemory from "@app/components/organisms/Cityleague/CityleagueEventLinkMemory";
import CityleagueHubLinkMemory from "@app/components/organisms/Cityleague/CityleagueHubLinkMemory";

import { OfficialEventType } from "@app/types/official_event";
import {
  CityleagueTerm,
  findTermByDate,
  formatEventDate,
  formatTermRange,
  getAllCityleagueEventRefs,
  getCityleagueSeasons,
  getEnvironments,
  getRelatedCityleagueEvents,
  toMonthKey,
} from "@app/utils/cityleague";
import {
  dateParamToMonthKey,
  formatDateParam,
  formatMonthKey,
  toDateParam,
} from "@app/utils/cityleagueDate";
import { packCityleagueDates } from "@app/utils/cityleagueDateSkeletonHint";
import { CityleagueHubHint, summarizeCityleagueHub } from "@app/utils/cityleagueHubSkeletonHint";
import { packCityleagueEvents } from "@app/utils/cityleagueResultSkeletonHint";
import { toCityleagueDateRefs } from "@app/utils/cityleagueSkeletonHintServer";

type Props = {
  event: OfficialEventType;
};

// 同じ月の何件を並べるか。多すぎるとページ末尾がリンクの壁になるため、
// 1画面で見渡せる程度に留める。
const LIMIT = 20;

// 個別ページ同士を横に繋ぐセクション。
//
// これが無いと個別ページへの内部リンクは開催月ハブからの1本だけになり、
// クローラは1ページ辿るたびにハブへ戻る必要がある。同じ月の他会場と、
// 所属する月・シーズン・環境のハブを並べることで、個別ページ間を直接横断できる。
export default async function CityleagueRelatedSection({ event }: Props) {
  const monthKey = toMonthKey(event.date);

  // 関連リンクは本文の付随物なので、取得に失敗してもページ本体は出す
  // （getJson は障害時に例外を投げる）。出せる軸だけ出す。
  const [relatedEvents, seasons, environments, eventRefs] = await Promise.all([
    getRelatedCityleagueEvents(event, LIMIT).catch(() => []),
    getCityleagueSeasons().catch(() => []),
    getEnvironments().catch(() => []),
    getAllCityleagueEventRefs().catch(() => []),
  ]);

  const season = findTermByDate(seasons, event.date);
  const environment = findTermByDate(environments, event.date);

  // 該当が見つかった軸だけ出す。シーズン・環境は期間外の日付だと引けないことがある。
  const dateParam = toDateParam(event.date);
  const hubs = [
    {
      href: `/cityleague_results/dates/${dateParam}`,
      icon: LuCalendarDays,
      label: `${formatDateParam(dateParam)}の結果`,
    },
    {
      href: `/cityleague_results/months/${monthKey}`,
      icon: LuCalendar,
      label: `${formatMonthKey(monthKey)}の結果`,
    },
  ];

  if (season) {
    hubs.push({
      href: `/cityleague_results/seasons/${season.id}`,
      icon: LuTrophy,
      label: season.title,
    });
  }

  if (environment) {
    hubs.push({
      href: `/cityleague_results/environments/${environment.id}`,
      icon: LuLayers,
      label: `環境『${environment.title}』`,
    });
  }

  // 押した先のページの骨格へ、題や日ごとの大会数を引き継ぐ
  const refs = toCityleagueDateRefs(eventRefs);
  const termHint = (term: CityleagueTerm): CityleagueHubHint => {
    const from = toDateParam(term.from_date);
    const to = toDateParam(term.to_date);

    return {
      title: term.title,
      subtitle: formatTermRange(term),
      ...summarizeCityleagueHub(
        refs.filter((ref) => from <= ref.dateParam && ref.dateParam <= to),
      ),
    };
  };
  const hubHints: Record<string, CityleagueHubHint> = {
    [`/cityleague_results/months/${monthKey}`]: summarizeCityleagueHub(
      refs.filter((ref) => dateParamToMonthKey(ref.dateParam) === monthKey),
    ),
    ...(season && { [`/cityleague_results/seasons/${season.id}`]: termHint(season) }),
    ...(environment && {
      [`/cityleague_results/environments/${environment.id}`]: termHint(environment),
    }),
  };
  const dateHints = packCityleagueDates(
    refs.filter((ref) => ref.dateParam === dateParam),
    () => ({ title: event.title, environment: environment?.title }),
  );

  return (
    <section className="flex flex-col gap-4 pt-6 pb-2">
      {relatedEvents.length > 0 && (
        <CityleagueEventLinkMemory
          events={packCityleagueEvents(relatedEvents)}
          className="flex flex-col gap-2"
        >
          <h2 className="px-0.5 font-bold text-small text-default-700">
            {formatMonthKey(monthKey)}に開催された他のシティリーグ
          </h2>

          <ul className="flex flex-col divide-y divide-default-100 overflow-hidden rounded-2xl border border-default-100 bg-content1">
            {relatedEvents.map((related) => (
              <li key={related.id}>
                <Link
                  href={`/cityleague_results/${related.id}`}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-default-50"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate font-bold text-small">
                      {related.shop_name}
                    </span>
                    <span className="text-tiny text-default-400">
                      {formatEventDate(related.date)} / {related.league_title}リーグ /{" "}
                      {related.prefecture_name}
                    </span>
                  </span>
                  <LuChevronRight className="shrink-0 text-default-300" />
                </Link>
              </li>
            ))}
          </ul>
        </CityleagueEventLinkMemory>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="px-0.5 font-bold text-small text-default-700">
          まとめて結果を見る
        </h2>

        {/* 縦に1つずつ並べる。横に流すと2つ目が右端まで伸び、右下のフローティングボタン
            (トップへ戻る)に重なって押せなくなる。左寄せ・中身の幅なので右側は空く */}
        <CityleagueHubLinkMemory dates={dateHints} hubs={hubHints}>
          <nav className="flex flex-col items-start gap-2">
            {hubs.map((hub) => (
              <Link
                key={hub.href}
                href={hub.href}
                className="flex items-center gap-1 rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
              >
                <hub.icon className="h-3 w-3 shrink-0 text-primary" />
                <span>{hub.label}</span>
              </Link>
            ))}
          </nav>
        </CityleagueHubLinkMemory>
      </div>
    </section>
  );
}

import Link from "next/link";

import {
  LuCalendar,
  LuCalendarDays,
  LuChevronRight,
  LuExternalLink,
  LuLayers,
  LuStore,
  LuTrophy,
} from "react-icons/lu";

import { formatCityleagueWinner } from "@app/components/organisms/Cityleague/CityleagueEventLinkList";
import CityleagueEventLinkMemory from "@app/components/organisms/Cityleague/CityleagueEventLinkMemory";
import CityleagueHubLinkMemory from "@app/components/organisms/Cityleague/CityleagueHubLinkMemory";

import { CityleagueWinnerType } from "@app/types/cityleague_result";
import { OfficialEventType } from "@app/types/official_event";
import {
  findTermByDate,
  formatEventDate,
  getAllCityleagueEventRefs,
  getCityleagueEventsInTerm,
  getCityleagueSeasons,
  getEnvironments,
  monthKeyToTerm,
  toMonthKey,
} from "@app/utils/cityleague";
import { formatDateParam, formatMonthKey, toDateParam } from "@app/utils/cityleagueDate";
import { packCityleagueDates } from "@app/utils/cityleagueDateSkeletonHint";
import { CityleagueHubHint } from "@app/utils/cityleagueHubSkeletonHint";
import { pickRelatedCityleagueEvents } from "@app/utils/cityleagueRelated";
import { cityleagueShopPath } from "@app/utils/cityleagueShop";
import { packCityleagueEvents } from "@app/utils/cityleagueResultSkeletonHint";
import {
  cityleagueMonthHint,
  cityleagueTermHint,
  toCityleagueDateRefs,
} from "@app/utils/cityleagueSkeletonHintServer";
import { getCityleagueWinners } from "@app/utils/cityleagueWinner";
import { LabArchetypeLink } from "@app/utils/deckArchetype";
import { vslabArchetypePageUrl } from "@app/utils/similarDecks";
import { vslabEventDatePageUrl, vslabEventPageUrl } from "@app/utils/vslabPages";

// バトラボへ送る札(種類のページ・同じ大会・同じ開催日)。下の「まとめて結果を見る」の札と同じ形
const LAB_CHIP =
  "flex items-center gap-1 rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100";

type Props = {
  event: OfficialEventType;
  // この大会の入賞デッキの種類(順位順・重複なし)。バトラボのデッキ種類ページへ送る。無ければ節を出さない
  labArchetypes?: LabArchetypeLink[];
};

/*
 * 個別ページ同士を横に繋ぐセクション。
 *
 * これが無いと個別ページへの内部リンクはハブ(開催月・開催日など)からだけになり、
 * クローラは1ページ辿るたびにハブへ戻る必要がある。同じ日の他会場・同じ都道府県の前後の大会と、
 * 所属する日・月・シーズン・環境のハブを並べることで、個別ページ間を直接横断できる。
 *
 * 並べる大会は、大会ごとに違う「近い大会」にする(選び方と理由は utils/cityleagueRelated)。
 * 以前は同じ月の先頭 20 件を全ページが並べていて、リンクがその 20 件にだけ集まっていた。
 */
export default async function CityleagueRelatedSection({ event, labArchetypes = [] }: Props) {
  const monthKey = toMonthKey(event.date);
  const monthTerm = monthKeyToTerm(monthKey);

  // 関連リンクは本文の付随物なので、取得に失敗してもページ本体は出す
  // （getJson は障害時に例外を投げる）。出せる軸だけ出す。
  const [monthEvents, seasons, environments, eventRefs] = await Promise.all([
    // 開催月のページと同じ取得(同じ URL)なので、キャッシュを分け合う
    monthTerm
      ? getCityleagueEventsInTerm(monthTerm.fromDate, monthTerm.toDate).catch(() => [])
      : Promise.resolve([]),
    getCityleagueSeasons().catch(() => []),
    getEnvironments().catch(() => []),
    getAllCityleagueEventRefs().catch(() => []),
  ]);

  const { sameDate, samePrefecture } = pickRelatedCityleagueEvents(event, monthEvents);
  const relatedEvents = [...sameDate, ...samePrefecture];

  /*
   * 各行に添える優勝デッキ。リンクの文言が店舗名だけだと、リンク先で「何のデッキが勝ったか」が
   * 伝わらない(検索エンジンにも、読む人にも)。一覧の「最近開催されたシティリーグ」と同じ取得で、
   * 結果は個別ページと同じキャッシュ(24時間)から引く。取れなければ優勝の行が無いだけにする。
   */
  const winners: Record<number, CityleagueWinnerType> =
    relatedEvents.length > 0
      ? await getCityleagueWinners(relatedEvents).catch(() => ({}))
      : {};

  const season = findTermByDate(seasons, event.date);
  const environment = findTermByDate(environments, event.date);

  // 該当が見つかった軸だけ出す。シーズン・環境は期間外の日付だと引けないことがある。
  const dateParam = toDateParam(event.date);
  const hubs = [
    // この店舗(会場)で開かれた大会の一覧。結果のある大会の店舗には、必ず店舗のページがある
    ...(event.shop_id > 0 && event.shop_name
      ? [
          {
            href: cityleagueShopPath(event.shop_id),
            icon: LuStore,
            label: `${event.shop_name}の結果`,
          },
        ]
      : []),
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
  const hubHints: Record<string, CityleagueHubHint> = {
    [`/cityleague_results/months/${monthKey}`]: cityleagueMonthHint(refs, monthKey),
    ...(season && {
      [`/cityleague_results/seasons/${season.id}`]: cityleagueTermHint(refs, season),
    }),
    ...(environment && {
      [`/cityleague_results/environments/${environment.id}`]: cityleagueTermHint(refs, environment),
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
          className="flex flex-col gap-4"
        >
          <RelatedEventList
            title={`${formatEventDate(event.date)}に開催された他のシティリーグ`}
            events={sameDate}
            winners={winners}
            // 開催日は見出しにあるので、行では繰り返さない
            describe={(related) =>
              `${related.league_title}リーグ / ${related.prefecture_name}`
            }
          />

          <RelatedEventList
            title={`${formatMonthKey(monthKey)}に${event.prefecture_name}で開催されたシティリーグ`}
            events={samePrefecture}
            winners={winners}
            // 都道府県は見出しにあるので、行では繰り返さない
            describe={(related) =>
              `${formatEventDate(related.date)} / ${related.league_title}リーグ`
            }
          />
        </CityleagueEventLinkMemory>
      )}

      {/*
        入賞デッキの種類ごとの分析(採用カード・入賞数の推移)は、姉妹サービスのバトラボにある。
        バトレコには種類ごとのページが無いので、同じ内容を作らずにそちらへ送る。
        バトレコ → バトラボのリンクは、これまで記録の詳細(ログイン後)にしか無かった。
        別タブで開くのは、見ていた大会をこちらに残すため。同じ運営のサイトなのでリファラは渡す。
      */}
      {labArchetypes.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="px-0.5 font-bold text-small text-default-700">
            入賞デッキの種類をバトラボで見る
          </h2>

          <nav className="flex flex-wrap gap-2">
            {labArchetypes.map((archetype) => (
              <a
                key={archetype.id}
                href={vslabArchetypePageUrl(archetype.id)}
                target="_blank"
                rel="noopener"
                className={LAB_CHIP}
              >
                <span>{archetype.name}</span>
                <LuExternalLink className="h-3 w-3 shrink-0 text-default-400" />
              </a>
            ))}
          </nav>

          {/*
            同じ大会・同じ開催日のバトラボのページ。上の種類のページは「その種類の全体」で、
            こちらは「この大会(この日)で何が何件入賞したか」の内訳へ 1 回で着く。
            公式イベントの ID と開催日はバトラボと同じなので、URL は手元の値で組める。
            分類が届いている(= バトラボの索引にこの大会がある)ときだけ出すので、行き先が 404 にならない。
            縦に並べるのは下の「まとめて結果を見る」と同じ理由(右下のボタンに重ねない)。
          */}
          <nav className="flex flex-col items-start gap-2">
            <a href={vslabEventPageUrl(event.id)} target="_blank" rel="noopener" className={LAB_CHIP}>
              <span>この大会のデッキ種類の内訳</span>
              <LuExternalLink className="h-3 w-3 shrink-0 text-default-400" />
            </a>
            <a
              href={vslabEventDatePageUrl(dateParam)}
              target="_blank"
              rel="noopener"
              className={LAB_CHIP}
            >
              <span>{formatDateParam(dateParam)}の全会場のデッキ種類の内訳</span>
              <LuExternalLink className="h-3 w-3 shrink-0 text-default-400" />
            </a>
          </nav>

          <p className="px-0.5 text-tiny text-default-400">
            バトラボは、シティリーグの入賞デッキを分析する姉妹サービスです。種類ごとの採用カードや入賞数の推移、大会・開催日ごとの内訳を見られます。
          </p>
        </div>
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
                // 店舗名は長いことがある。枠からはみ出さないよう、入りきらないぶんは「…」にする
                className="flex max-w-full items-center gap-1 rounded-full border border-default-200 bg-content1 px-2.5 py-1 font-bold text-tiny text-default-600 hover:bg-default-100"
              >
                <hub.icon className="h-3 w-3 shrink-0 text-primary" />
                <span className="truncate">{hub.label}</span>
              </Link>
            ))}
          </nav>
        </CityleagueHubLinkMemory>
      </div>
    </section>
  );
}

// 関連する大会の一覧(見出し + 個別ページへのリンク)。1件も無ければ見出しごと出さない
function RelatedEventList({
  title,
  events,
  winners,
  describe,
}: {
  title: string;
  events: OfficialEventType[];
  winners: Record<number, CityleagueWinnerType>;
  // 店舗名の下に添える行(開催日・リーグ・都道府県のうち、見出しに無いもの)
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
                {winners[related.id] && (
                  <span className="truncate text-tiny text-default-500">
                    優勝：{formatCityleagueWinner(winners[related.id])}
                  </span>
                )}
              </span>
              <LuChevronRight className="shrink-0 text-default-300" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

import ScrollUpFloating from "@app/components/atoms/Floating/ScrollUpFloating";
import BackLink from "@app/components/molecules/BackLink";
import PinnedBar from "@app/components/molecules/PinnedBar";
import {
  ChampionsleagueEventHeadingCard,
  ChampionsleagueLeagueHeaderCard,
  ChampionsleagueRankHeading,
} from "@app/components/organisms/Championsleague/ChampionsleagueLeagueParts";
import { CHAMPIONSLEAGUE_RESULT_BAR_CLASS } from "@app/components/organisms/Championsleague/championsleagueResultBar";
import CityleagueHubLinkMemory from "@app/components/organisms/Cityleague/CityleagueHubLinkMemory";
import CityleagueResultCard from "@app/components/organisms/Cityleague/CityleagueResultCard";

import {
  ChampionsleagueEventResultType,
  ChampionsleagueResult,
} from "@app/types/championsleague_result";
import { ChampionsleagueScheduleType } from "@app/types/championsleague_schedule";
import { DeckArchetypeMap } from "@app/types/deck_archetype";
import { DeckSummaryType } from "@app/types/deckcard";
import { OfficialEventType } from "@app/types/official_event";

import { championsleagueLeagueTitle } from "@app/utils/championsleague";
import { ChampionsleagueLeagueView } from "@app/utils/championsleagueLeagueSkeletonHint";
import { formatEventDate, formatEventMonthDay, formatTermRange } from "@app/utils/cityleague";
import { buildRankSections } from "@app/utils/cityleagueRank";
import { deckDisplayName, isDeckArchetypeChampionsleague } from "@app/utils/deckArchetype";
import { safeExternalUrl } from "@app/utils/url";

type Props = {
  schedule: ChampionsleagueScheduleType;
  leagueType: number;
  // このリーグ区分の結果。区分は通常1イベント(1日)だが、1日目/2日目に分かれた場合に
  // 取りこぼさないよう配列で受ける。開催日の古い順で渡すこと(表示も要約もその順に従う)。
  eventResults: ChampionsleagueEventResultType[];
  // official_events から引いた大会名・会場。取れなかったイベントは含まれない。
  officialEvents: Record<number, OfficialEventType>;
  // デッキコードごとのカード内訳の要約(サーバ側で取得済み)。
  deckSummaries?: Record<string, DeckSummaryType>;
  // デッキコードごとの種類(バトラボのデッキ分類。2027 シーズン以降の大会だけ)。無いデッキは種類の行を出さない
  deckArchetypes?: DeckArchetypeMap;
  // 同じ大会の他区分・他大会へのリンク。サーバコンポーネントのまま受け取るため props で差し込む。
  relatedSection?: React.ReactNode;
};

/**
 * イベントの見出し。
 *
 * official_events の大会名は「チャンピオンズリーグ2026 大阪 マスターリーグDay2」のように
 * 大会名を先頭に含む。ページの h1 と重複するので、その部分は落として区分だけを見出しにする。
 * 末尾に付くことのある【2026年3月28日（土）開催】も、見出しのすぐ下に開催日を出すので落とす。
 * official_events が引けなかったときは league_type から組み立てる。
 */
export function buildEventHeading(
  schedule: ChampionsleagueScheduleType,
  eventResult: ChampionsleagueEventResultType,
  officialEvent?: OfficialEventType,
): string {
  const leagueTitle = championsleagueLeagueTitle(eventResult.league_type);
  const fallback = leagueTitle ? `${leagueTitle}リーグ` : "結果";

  if (!officialEvent?.title) return fallback;

  // championsleague_schedules.title には末尾に空白を持つものがある(cl2025_aichi)
  const prefix = schedule.title.trim();
  const title = officialEvent.title.replace(/【[^】]*開催】/g, "").trim();

  if (title.startsWith(prefix)) {
    const rest = title.slice(prefix.length).trim();

    return rest === "" ? fallback : rest;
  }

  return title;
}

/**
 * 同じ区分に複数のイベントがあるとき、イベント同士を見分けるための短い呼び名。
 *
 * 見出し(buildEventHeading)から、どのイベントにも共通する区分名を落とす。
 *   「シニアリーグ 1日目大会」→「1日目大会」
 *   「マスターリーグ グループA」→「グループA」
 * 区分名しか残らないとき(official_events が引けなかったときなど)は開催日の月日で呼ぶ。
 */
export function buildEventLabel(
  heading: string,
  eventResult: Pick<ChampionsleagueEventResultType, "league_type" | "date">,
): string {
  const leagueTitle = championsleagueLeagueTitle(eventResult.league_type);

  const prefix = leagueTitle ? `${leagueTitle}リーグ` : "";
  const label = heading.startsWith(prefix) ? heading.slice(prefix.length).trim() : heading;

  return label === "" || label === "結果" ? formatEventMonthDay(eventResult.date) : label;
}

// 「△△選手（デッキ分類名）」。シティリーグの個別ページの冒頭文と同じ形にする。
// デッキの呼び名はデッキ分類の名前を優先し、無ければ主なポケモン(deckDisplayName)。
// 入賞カードに出る種類と食い違わないようにする。どちらも取れなかったときは選手名だけにする。
export function formatChampionsleagueWinner(
  winner: ChampionsleagueResult,
  deckSummaries: Record<string, DeckSummaryType>,
  deckArchetypes: DeckArchetypeMap = {},
): string {
  const deckName = deckDisplayName(
    deckArchetypes[winner.deck_code],
    deckSummaries[winner.deck_code],
  );

  return deckName ? `${winner.player_name}選手（${deckName}）` : `${winner.player_name}選手`;
}

/**
 * 区分の優勝を載せるイベント。要約文と検索結果の説明文が同じ人を挙げるよう、ここで選ぶ。
 *
 * 1日目大会と2日目大会は別々の大会で、それぞれに優勝がいるので両方を載せる(label 付き)。
 * 予選の組(グループA〜C)と Day2 のように1つの大会の途中が並ぶ区分や、大会名が引けず
 * どちらか分からないときは、区分の優勝として通りが良い最終日だけにする(label なし)。
 * イベントの並び順に左右されないよう、開催日の古い順に並べてから選ぶ。
 */
export function findHeadlineEvents(
  schedule: ChampionsleagueScheduleType,
  eventResults: ChampionsleagueEventResultType[],
  officialEvents: Record<number, OfficialEventType>,
): { eventResult: ChampionsleagueEventResultType; label: string | null }[] {
  const sorted = [...eventResults].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
  const labeled = sorted.map((eventResult) => ({
    eventResult,
    label: buildEventLabel(
      buildEventHeading(schedule, eventResult, officialEvents[eventResult.official_event_id]),
      eventResult,
    ),
  }));

  if (labeled.length > 1 && labeled.every(({ label }) => /^\d+日目大会$/.test(label))) {
    return labeled;
  }

  return sorted.slice(-1).map((eventResult) => ({ eventResult, label: null }));
}

// 「優勝は△△選手（デッキ分類名）。」。1日目大会と2日目大会に分かれた区分は
// 「優勝は、1日目大会が△△選手（…）、2日目大会が○○選手（…）。」。優勝が無ければ空文字。
export function formatHeadlineWinners(
  schedule: ChampionsleagueScheduleType,
  eventResults: ChampionsleagueEventResultType[],
  officialEvents: Record<number, OfficialEventType>,
  deckSummaries: Record<string, DeckSummaryType>,
  deckArchetypes: DeckArchetypeMap = {},
): string {
  const winners = findHeadlineEvents(schedule, eventResults, officialEvents).flatMap(
    ({ eventResult, label }) => {
      const winner = eventResult.results.find((result) => result.rank === 1);
      if (!winner) return [];

      return [
        (label ? `、${label}が` : "") +
          formatChampionsleagueWinner(winner, deckSummaries, deckArchetypes),
      ];
    },
  );

  return winners.length > 0 ? `優勝は${winners.join("")}。` : "";
}

// 題名に載せる、区分の優勝デッキの呼び名。載せるイベントは要約文(formatHeadlineWinners)と同じ。
// 呼びようのないデッキは空文字のまま返す(題名の側で省く)
export function headlineWinnerDeckNames(
  schedule: ChampionsleagueScheduleType,
  eventResults: ChampionsleagueEventResultType[],
  officialEvents: Record<number, OfficialEventType>,
  deckSummaries: Record<string, DeckSummaryType>,
  deckArchetypes: DeckArchetypeMap = {},
): string[] {
  return findHeadlineEvents(schedule, eventResults, officialEvents).flatMap(({ eventResult }) => {
    const winner = eventResult.results.find((result) => result.rank === 1);
    if (!winner) return [];

    return [deckDisplayName(deckArchetypes[winner.deck_code], deckSummaries[winner.deck_code])];
  });
}

// 区分ページに出すもののうち、入賞カード以外。eventResults は開催日の古い順で渡す
export function buildChampionsleagueLeagueView(
  schedule: ChampionsleagueScheduleType,
  leagueType: number,
  eventResults: ChampionsleagueEventResultType[],
  officialEvents: Record<number, OfficialEventType>,
  deckSummaries: Record<string, DeckSummaryType> = {},
  deckArchetypes: DeckArchetypeMap = {},
): ChampionsleagueLeagueView {
  const scheduleTitle = schedule.title.trim();
  const leagueTitle = championsleagueLeagueTitle(leagueType);
  const term = formatTermRange(schedule);
  const hasMultipleEvents = eventResults.length > 1;

  const resultCount = eventResults.reduce(
    (total, eventResult) => total + eventResult.results.length,
    0,
  );
  const deckCodeCount = eventResults.reduce(
    (total, eventResult) =>
      total + eventResult.results.filter((result) => !!result.deck_code).length,
    0,
  );

  // 会場は official_events にしか無い。イベントごとに同じ値が入るため、引けた最初のものを使う。
  const venue = eventResults
    .map((eventResult) => officialEvents[eventResult.official_event_id]?.venue)
    .find((value) => !!value);

  // 検索結果から直接開かれたとき、何のページなのかを冒頭の1文で伝える。
  const summary =
    `${term}に${venue ? `${venue}で` : ""}開催された${scheduleTitle}` +
    `${leagueTitle ? `（${leagueTitle}リーグ）` : ""}の結果です。` +
    formatHeadlineWinners(schedule, eventResults, officialEvents, deckSummaries, deckArchetypes) +
    `入賞${resultCount}名のうち、${deckCodeCount}名のデッキコードとカードリストを掲載しています。`;

  return {
    scheduleTitle,
    leagueName: leagueTitle ? `${leagueTitle}リーグ` : "結果",
    term,
    venue: venue || undefined,
    resultCount,
    deckCodeCount,
    summary,
    events: eventResults.map((eventResult) => {
      const heading = buildEventHeading(
        schedule,
        eventResult,
        officialEvents[eventResult.official_event_id],
      );

      return {
        officialEventId: eventResult.official_event_id,
        heading,
        label: hasMultipleEvents ? buildEventLabel(heading, eventResult) : null,
        dateText: formatEventDate(eventResult.date),
        ranks: eventResult.results.map((result) => result.rank),
      };
    }),
  };
}

/**
 * リーグ区分ごとの結果ページ本体。
 *
 * 大会単位で1ページにまとめると入賞者が最大64名になり、マスターだけを見に来た人にも
 * 全区分のデッキ画像を読み込ませることになるため、区分ごとにページを分けている。
 *
 * データはサーバコンポーネント側で取得済みのものを受け取る。ここで fetch しないことで、
 * 検索エンジンに入賞者・デッキの内訳が入ったHTMLがそのまま渡る。
 */
export default function ChampionsleagueResultByLeague({
  schedule,
  leagueType,
  eventResults,
  officialEvents,
  deckSummaries = {},
  deckArchetypes = {},
  relatedSection,
}: Props) {
  const schedulePath = `/cityleague_results/championsleagues/${schedule.id}`;
  // デッキの種類が付く大会か。デッキコードの無い入賞にも unknown の 2 枠と「デッキコード未掲載」を
  // 出し、他の入賞と同じ形にする(骨格の loading.tsx と同じ判定)
  const withDeckArchetype = isDeckArchetypeChampionsleague(schedule.id);
  // 1日目大会/2日目大会のように、別々の大会が1ページに並ぶ区分か。どちらも優勝〜ベスト16の
  // 同じ並びなので、境目と「今どちらを見ているか」が分かる見せ方に切り替える
  const hasMultipleEvents = eventResults.length > 1;
  // 入賞カード以外に出すもの。骨格も同じものを受け取って、同じ部品で描く
  const view = buildChampionsleagueLeagueView(
    schedule,
    leagueType,
    eventResults,
    officialEvents,
    deckSummaries,
    deckArchetypes,
  );

  return (
    // 上の余白(旧 pt-1)は先頭の固定バーの中身(pt-3 = 旧 pt-1 + py-2)が持つ
    <div className="flex flex-col gap-3 pb-3">
      <ScrollUpFloating />

      {/*
        SEO流入で直接開かれることが多いため、大会ページへの導線を先頭に置く。
        入賞者が16名並んで縦に長くなるので、スクロールしても常に戻れるようヘッダーの直下に
        固定する(PinnedBar。sticky にしない理由はそちら)。PinnedBar はクライアントの入れ物で、
        中の BackLink はサーバコンポーネントのまま(next/link)HTML に載る。
      */}
      <PinnedBar className={CHAMPIONSLEAGUE_RESULT_BAR_CLASS}>
        {/* 大会ページの骨格へ、大会名と会期を引き継ぐ */}
        <CityleagueHubLinkMemory
          hubs={{ [schedulePath]: { title: view.scheduleTitle, subtitle: view.term } }}
          className="min-w-0"
        >
          <BackLink href={schedulePath} label={view.scheduleTitle} />
        </CityleagueHubLinkMemory>
      </PinnedBar>

      <ChampionsleagueLeagueHeaderCard view={view} />

      {eventResults.map((eventResult, eventIndex) => {
        const event = view.events[eventIndex];

        return (
          <section
            key={eventResult.official_event_id}
            // 2つ目以降は前のイベントの最後のカードから大きく離し、別の大会だと分かるようにする
            className={`flex flex-col gap-2 ${eventIndex === 0 ? "pt-2" : "pt-10"}`}
          >
            <ChampionsleagueEventHeadingCard
              event={event}
              emphasized={hasMultipleEvents}
              resultUrl={safeExternalUrl(eventResult.event_detail_result_url)}
            />

            {/* 順位ごとに区切ることで、同じ「ベスト16」ラベルが8枚並ぶ冗長さをなくす */}
            {buildRankSections(eventResult.results).map((section) => (
              <section
                key={`${eventResult.official_event_id}-${section.key}`}
                className="flex flex-col gap-2"
              >
                <ChampionsleagueRankHeading section={section} eventLabel={event.label} />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {section.results.map((result) => (
                    <CityleagueResultCard
                      key={`${eventResult.official_event_id}-${result.player_id}`}
                      result={result}
                      date={eventResult.date}
                      showRankLabel={false}
                      deckSummary={deckSummaries[result.deck_code]}
                      deckArchetype={deckArchetypes[result.deck_code]}
                      withDeckArchetype={withDeckArchetype}
                    />
                  ))}
                </div>
              </section>
            ))}
          </section>
        );
      })}

      {relatedSection}
    </div>
  );
}

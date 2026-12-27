import { cache } from "react";

import { CityleagueTerm, getCityleagueEventsInTerm, getEnvironments } from "@app/utils/cityleague";
import {
  YearDeckSummary,
  YearEventsSummary,
  monthsInRange,
  parseYearDeckSummary,
  summarizeYearEvents,
  yearDeckRange,
  yearQuarters,
} from "@app/utils/cityleagueYearReview";
import { toJSTDateString } from "@app/utils/date";

/*
 * 年ごとのまとめ(utils/cityleagueYearReview)の取得。サーバ側だけで使う。
 *
 * デッキの集計はバトラボ(vslab)の /api/archetypes を期間で引く。バトラボ側も 1 時間持つ集計で、
 * 数字は結果が増えたときにしか変わらないので、こちらも 1 時間持つ。
 * 取れなかった集計は null にして、その節だけ出さない(大会数はバトレコの API から出せる)。
 */

// vslab の公開オリジン。開発機ではローカルの vslab を VSLAB_ORIGIN で指す(deckArchetypeServer と同じ)
const DEFAULT_VSLAB_ORIGIN = "https://lab.vsrecorder.mobi";

const REVALIDATE_SECONDS = 60 * 60;

// vslab が応答しないときにページを待たせない上限。集計がキャッシュに無いときで 0.5 秒ほど
const TIMEOUT_MS = 5000;

async function fetchYearDeckSummary(query: string): Promise<YearDeckSummary | null> {
  const url = `${process.env.VSLAB_ORIGIN || DEFAULT_VSLAB_ORIGIN}/api/archetypes?${query}`;

  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      // cache を明示しないと revalidate が効かない(理由は utils/coreApi.ts)
      cache: "force-cache",
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`vslab responded ${res.status}: ${url}`);
      return null;
    }

    return parseYearDeckSummary(await res.json());
  } catch (error) {
    console.warn(`failed to fetch the year deck summary from vslab: ${url}`, error);
    return null;
  }
}

export type YearDeckEnvironment = {
  id: string;
  title: string;
  summary: YearDeckSummary;
};

export type YearDeckMonth = {
  monthKey: string;
  month: number;
  summary: YearDeckSummary;
};

export type YearDeckReview = {
  // 分類がある期間ぜんぶ
  overall: YearDeckSummary;
  // 環境ごと(古い順)。その年の中の大会だけを数える
  environments: YearDeckEnvironment[];
  // 月ごと(古い順)
  months: YearDeckMonth[];
};

export type CityleagueYearReview = {
  year: number;
  events: YearEventsSummary;
  // デッキの分類が無い年・バトラボから取れなかったときは null
  deck: YearDeckReview | null;
};

// その年に掛かる環境(古い順)。期間が分類のある範囲と重なるものだけ
function environmentsInRange(
  environments: CityleagueTerm[],
  range: { from: string; to: string },
): CityleagueTerm[] {
  return environments
    .filter(
      (environment) =>
        toJSTDateString(environment.from_date) <= range.to &&
        toJSTDateString(environment.to_date) >= range.from,
    )
    .sort((a, b) => toJSTDateString(a.from_date).localeCompare(toJSTDateString(b.from_date)));
}

async function getYearDeckReview(year: number): Promise<YearDeckReview | null> {
  const range = yearDeckRange(year);
  if (!range) return null;

  const period = `from=${range.from}&to=${range.to}`;
  const months = monthsInRange(range);

  const [overall, environments, monthSummaries] = await Promise.all([
    fetchYearDeckSummary(period),
    // 環境の一覧が取れなくても、ほかの節は出す
    getEnvironments()
      .catch(() => [] as CityleagueTerm[])
      .then((list) =>
        Promise.all(
          environmentsInRange(list, range).map(async (environment) => ({
            id: environment.id,
            title: environment.title,
            // 年をまたぐ環境は、その年の中の大会だけを数える。バトラボの索引に無い環境は 400 → null
            summary: await fetchYearDeckSummary(
              `env=${encodeURIComponent(environment.id)}&${period}`,
            ),
          })),
        ),
      ),
    Promise.all(
      months.map(async (month) => ({
        monthKey: month.monthKey,
        month: month.month,
        summary: await fetchYearDeckSummary(`from=${month.from}&to=${month.to}`),
      })),
    ),
  ]);

  if (!overall) return null;

  return {
    overall,
    environments: environments.filter(
      (environment): environment is YearDeckEnvironment => environment.summary !== null,
    ),
    months: monthSummaries.filter((month): month is YearDeckMonth => month.summary !== null),
  };
}

/*
 * その年のまとめ。題名・説明(generateMetadata)とページの両方が使うので、1 回の要求の中では
 * 1 度だけ組み立てる。
 */
export const getCityleagueYearReview = cache(async (year: number): Promise<CityleagueYearReview> => {
  const [quarters, deck] = await Promise.all([
    Promise.all(yearQuarters(year).map(({ from, to }) => getCityleagueEventsInTerm(from, to))),
    getYearDeckReview(year),
  ]);

  return { year, events: summarizeYearEvents(year, quarters.flat()), deck };
});

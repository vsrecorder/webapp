import type { CityleagueHubPagerItem } from "@app/components/organisms/Cityleague/CityleagueHubPager";

import {
  getAllCityleagueEventRefs,
  getCityleagueSeasons,
  getEnvironments,
} from "@app/utils/cityleague";
import { adjacentKeys, adjacentTerms } from "@app/utils/cityleagueAdjacent";
import {
  dateParamToMonthKey,
  formatDateParam,
  formatMonthKey,
} from "@app/utils/cityleagueDate";
import {
  packCityleagueDates,
  PackedCityleagueDates,
} from "@app/utils/cityleagueDateSkeletonHint";
import { CityleagueHubHint } from "@app/utils/cityleagueHubSkeletonHint";
import {
  cityleagueDateLabel,
  cityleagueMonthHint,
  cityleagueTermHint,
  toCityleagueDateRefs,
} from "@app/utils/cityleagueSkeletonHintServer";

/*
 * 大会をまとめたページの末尾に置く、前後のページへのリンク(CityleagueHubPager)の中身を用意する。
 *
 * 前後は「結果が登録されている」開催日・開催月・シーズン・環境の中で決める(結果の無いページは 404)。
 * どれも、結果のある全大会の一覧(getAllCityleagueEventRefs)から求める。各ページが既に引いている
 * 取得と同じ URL なので、上流への往復は増えない。
 *
 * 付随するリンクなので、取れなくてもページは出す(前後のリンクが無いだけにする)。
 */
export type CityleagueHubPagerLinks = {
  older?: CityleagueHubPagerItem;
  newer?: CityleagueHubPagerItem;
  // 押した先のページの骨格へ引き継ぐ手がかり
  dates?: PackedCityleagueDates;
  hubs?: Record<string, CityleagueHubHint>;
};

// 開催日ページ(/cityleague_results/dates/[date])の前後
export async function getAdjacentCityleagueDates(
  dateParam: string,
): Promise<CityleagueHubPagerLinks> {
  try {
    const [eventRefs, seasons, environments] = await Promise.all([
      getAllCityleagueEventRefs(),
      // 骨格の手がかり(大会名・環境名)にだけ使うので、取れなくても前後は出す
      getCityleagueSeasons().catch(() => []),
      getEnvironments().catch(() => []),
    ]);
    const refs = toCityleagueDateRefs(eventRefs);
    const { older, newer } = adjacentKeys(
      refs.map((ref) => ref.dateParam),
      dateParam,
    );

    const toItem = (key: string | undefined) =>
      key === undefined
        ? undefined
        : {
            href: `/cityleague_results/dates/${key}`,
            title: formatDateParam(key),
            count: refs.filter((ref) => ref.dateParam === key).length,
          };

    return {
      older: toItem(older),
      newer: toItem(newer),
      dates: packCityleagueDates(
        refs.filter((ref) => ref.dateParam === older || ref.dateParam === newer),
        (key) => cityleagueDateLabel(seasons, environments, key),
      ),
    };
  } catch {
    return {};
  }
}

// 開催月ページ(/cityleague_results/months/[month])の前後
export async function getAdjacentCityleagueMonths(
  monthKey: string,
): Promise<CityleagueHubPagerLinks> {
  try {
    const refs = toCityleagueDateRefs(await getAllCityleagueEventRefs());
    const { older, newer } = adjacentKeys(
      refs.map((ref) => dateParamToMonthKey(ref.dateParam)),
      monthKey,
    );

    const hubs: Record<string, CityleagueHubHint> = {};
    const toItem = (key: string | undefined) => {
      if (key === undefined) return undefined;

      const href = `/cityleague_results/months/${key}`;
      hubs[href] = cityleagueMonthHint(refs, key);

      return { href, title: formatMonthKey(key), count: hubs[href].count };
    };

    return { older: toItem(older), newer: toItem(newer), hubs };
  } catch {
    return {};
  }
}

// シーズン・環境のページ(/cityleague_results/seasons/[id]・environments/[id])の前後
export async function getAdjacentCityleagueTerms(
  kind: "seasons" | "environments",
  id: string,
): Promise<CityleagueHubPagerLinks> {
  try {
    const [terms, eventRefs] = await Promise.all([
      kind === "seasons" ? getCityleagueSeasons() : getEnvironments(),
      getAllCityleagueEventRefs(),
    ]);
    const refs = toCityleagueDateRefs(eventRefs);
    const { older, newer } = adjacentTerms(
      terms,
      refs.map((ref) => ref.dateParam),
      id,
    );

    const hubs: Record<string, CityleagueHubHint> = {};
    const toItem = (term: (typeof terms)[number] | undefined) => {
      if (!term) return undefined;

      const href = `/cityleague_results/${kind}/${term.id}`;
      hubs[href] = cityleagueTermHint(refs, term);

      return {
        href,
        // 環境は、索引(環境から探す)と同じ呼び方にする
        title: kind === "seasons" ? term.title : `『${term.title}』環境`,
        count: hubs[href].count,
      };
    };

    return { older: toItem(older), newer: toItem(newer), hubs };
  } catch {
    return {};
  }
}

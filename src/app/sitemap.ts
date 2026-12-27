import { MetadataRoute } from "next";

import {
  getChampionsleagueLeagueRefs,
  getChampionsleagueScheduleSummaries,
} from "@app/utils/championsleague";
import {
  findTermByDate,
  getAllCityleagueEventRefs,
  getCityleagueSeasons,
  getEnvironments,
  toMonthKey,
} from "@app/utils/cityleague";
import { toDateParam } from "@app/utils/cityleagueDate";

// sitemap.ts はデフォルトでビルド時に静的生成される。しかし VSRECORDER_DOMAIN は
// docker-compose が実行時にのみ与えるため、静的生成すると URL に "https://undefined" が
// 焼き込まれてサイトマップが機能しなくなる。リクエスト時に評価させて実行時の値を読む。
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = "https://" + process.env.VSRECORDER_DOMAIN;

  const staticPages: MetadataRoute.Sitemap = [
    { url: url, changeFrequency: "always" },
    { url: url + "/cityleague_results", changeFrequency: "daily" },
    { url: url + "/cityleague_results/seasons", changeFrequency: "weekly" },
    { url: url + "/cityleague_results/environments", changeFrequency: "weekly" },
    { url: url + "/cityleague_results/months", changeFrequency: "weekly" },
    { url: url + "/cityleague_results/dates", changeFrequency: "weekly" },
    { url: url + "/cityleague_results/championsleagues", changeFrequency: "weekly" },
    { url: url + "/deck_meta", changeFrequency: "weekly" },
    { url: url + "/kizuna", changeFrequency: "weekly" },
    { url: url + "/terms", changeFrequency: "monthly" },
    { url: url + "/privacy", changeFrequency: "monthly" },
    { url: url + "/policy", changeFrequency: "monthly" },
  ];

  const [
    eventRefs,
    seasons,
    environments,
    championsleagueSummaries,
    championsleagueLeagueRefs,
  ] = await Promise.all([
    getAllCityleagueEventRefs(),
    getCityleagueSeasons(),
    getEnvironments(),
    getChampionsleagueScheduleSummaries(),
    getChampionsleagueLeagueRefs(),
  ]);

  // 結果が1件も無いシーズン・環境・月・開催日はページ自体を出さないため、sitemap にも載せない。
  const seasonIds = new Set<string>();
  const environmentIds = new Set<string>();
  const monthKeys = new Set<string>();
  const dateParams = new Set<string>();

  for (const ref of eventRefs) {
    seasonIds.add(findTermByDate(seasons, ref.date)?.id ?? "");
    environmentIds.add(findTermByDate(environments, ref.date)?.id ?? "");
    monthKeys.add(toMonthKey(ref.date));
    dateParams.add(toDateParam(ref.date));
  }
  seasonIds.delete("");
  environmentIds.delete("");

  // 個別ページは全期間を載せる。
  //
  // 2026-08 には Google のクロールが 1 日 15 件ほどしか無く、直近 2 シーズンだけに絞っていた。
  // 2026-12 の実測(11/29〜12/27 の nginx ログ)では 1 日 60〜200 件に増え、絞りの外にある古い大会も
  // 29 日で 2,354 ページが取られていて、検索からの個別ページへの着地の 3 割(562 件中 183 件)を
  // 古い大会が占めていた。クロールの量はもう律速ではないので、絞る理由が無くなった。
  // 全期間でも 1 万 URL 弱で、1 ファイルの上限(5 万 URL・50MB)には収まる。
  //
  // 結果が確定した過去のイベントは内容が変わらないため、lastModified に開催日を入れて
  // 再クロールの必要が無いことをクローラに伝える。
  const eventPages: MetadataRoute.Sitemap = eventRefs.map((event) => ({
    url: `${url}/cityleague_results/${event.id}`,
    lastModified: new Date(event.date),
    changeFrequency: "yearly",
  }));

  // 大型大会は大会ページ(区分の索引)とリーグ区分ごとの結果ページに分かれる。
  // シティリーグの個別ページと同じく全件を載せる。結果が確定した過去の大会は内容が変わらないので
  // lastModified に会期の最終日を入れて再クロールの必要が無いことを伝える。
  const scheduleToDate = new Map(
    championsleagueSummaries.map(({ schedule }) => [schedule.id, schedule.to_date]),
  );

  const championsleaguePages: MetadataRoute.Sitemap = [
    ...championsleagueSummaries.map(({ schedule }) => ({
      url: `${url}/cityleague_results/championsleagues/${schedule.id}`,
      lastModified: new Date(schedule.to_date),
      changeFrequency: "yearly" as const,
    })),
    ...championsleagueLeagueRefs.map((ref) => ({
      url: `${url}/cityleague_results/championsleagues/${ref.scheduleId}/${ref.slug}`,
      lastModified: new Date(scheduleToDate.get(ref.scheduleId) ?? Date.now()),
      changeFrequency: "yearly" as const,
    })),
  ];

  const hubPages: MetadataRoute.Sitemap = [
    ...[...seasonIds].map((id) => ({
      url: `${url}/cityleague_results/seasons/${id}`,
      changeFrequency: "weekly" as const,
    })),
    ...[...environmentIds].map((id) => ({
      url: `${url}/cityleague_results/environments/${id}`,
      changeFrequency: "weekly" as const,
    })),
    ...[...monthKeys].map((monthKey) => ({
      url: `${url}/cityleague_results/months/${monthKey}`,
      changeFrequency: "weekly" as const,
    })),
    ...[...dateParams].map((dateParam) => ({
      url: `${url}/cityleague_results/dates/${dateParam}`,
      changeFrequency: "weekly" as const,
    })),
  ];

  return [...staticPages, ...hubPages, ...championsleaguePages, ...eventPages];
}

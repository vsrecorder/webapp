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
import { GUIDE_INDEX, GUIDE_PAGES, guidePath } from "@app/utils/guidePages";
import {
  PAGE_REVISED_AT,
  keepLatest,
  sitemapLastModified,
} from "@app/utils/sitemapLastModified";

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
    // 使い方のページ(一覧と各ページ)。文面を直したときだけ変わる
    { url: url + GUIDE_INDEX.path, changeFrequency: "monthly" },
    ...GUIDE_PAGES.map((page) => ({
      url: url + guidePath(page.slug),
      changeFrequency: "monthly" as const,
    })),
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
  // あわせて、まとめごとのいちばん新しい開催日を覚える(まとめページの更新日に使う。結果が増えた日)。
  const seasonLatest = new Map<string, number>();
  const environmentLatest = new Map<string, number>();
  const monthLatest = new Map<string, number>();
  const dateLatest = new Map<string, number>();

  for (const ref of eventRefs) {
    keepLatest(seasonLatest, findTermByDate(seasons, ref.date)?.id ?? "", ref.date);
    keepLatest(environmentLatest, findTermByDate(environments, ref.date)?.id ?? "", ref.date);
    keepLatest(monthLatest, toMonthKey(ref.date), ref.date);
    keepLatest(dateLatest, toDateParam(ref.date), ref.date);
  }
  seasonLatest.delete("");
  environmentLatest.delete("");

  // 個別ページは全期間を載せる。
  //
  // 2026-08 には Google のクロールが 1 日 15 件ほどしか無く、直近 2 シーズンだけに絞っていた。
  // 2026-12 の実測(11/29〜12/27 の nginx ログ)では 1 日 60〜200 件に増え、絞りの外にある古い大会も
  // 29 日で 2,354 ページが取られていて、検索からの個別ページへの着地の 3 割(562 件中 183 件)を
  // 古い大会が占めていた。クロールの量はもう律速ではないので、絞る理由が無くなった。
  // 全期間でも 1 万 URL 弱で、1 ファイルの上限(5 万 URL・50MB)には収まる。
  //
  // 結果が確定した過去のイベントは内容が変わらないので、更新日(lastModified)は開催日を基本にする。
  // ただしページの作り(題名・見出し・本文)を変えたあとは、その日のほうを入れて読み直しを促す
  // (決め方は utils/sitemapLastModified)。
  const eventPages: MetadataRoute.Sitemap = eventRefs.map((event) => ({
    url: `${url}/cityleague_results/${event.id}`,
    lastModified: sitemapLastModified(event.date, PAGE_REVISED_AT.event),
    changeFrequency: "yearly",
  }));

  // 大型大会は大会ページ(区分の索引)とリーグ区分ごとの結果ページに分かれる。
  // シティリーグの個別ページと同じく全件を載せる。更新日は会期の最終日と、ページの作りを変えた日の
  // 新しいほう。
  const scheduleToDate = new Map(
    championsleagueSummaries.map(({ schedule }) => [schedule.id, schedule.to_date]),
  );

  const championsleaguePages: MetadataRoute.Sitemap = [
    ...championsleagueSummaries.map(({ schedule }) => ({
      url: `${url}/cityleague_results/championsleagues/${schedule.id}`,
      lastModified: sitemapLastModified(schedule.to_date, PAGE_REVISED_AT.championsleague),
      changeFrequency: "yearly" as const,
    })),
    ...championsleagueLeagueRefs.map((ref) => ({
      url: `${url}/cityleague_results/championsleagues/${ref.scheduleId}/${ref.slug}`,
      lastModified: sitemapLastModified(
        scheduleToDate.get(ref.scheduleId),
        PAGE_REVISED_AT.championsleague,
      ),
      changeFrequency: "yearly" as const,
    })),
  ];

  // まとめページの更新日は、そのまとめでいちばん新しい開催日(結果が増えた日)と、ページの作りを変えた日の
  // 新しいほう。以前は更新日を付けていなかった。
  const hubPagesOf = (path: string, latest: Map<string, number>): MetadataRoute.Sitemap =>
    [...latest].map(([key, time]) => ({
      url: `${url}/cityleague_results/${path}/${key}`,
      lastModified: sitemapLastModified(new Date(time), PAGE_REVISED_AT.hub),
      changeFrequency: "weekly" as const,
    }));

  const hubPages: MetadataRoute.Sitemap = [
    ...hubPagesOf("seasons", seasonLatest),
    ...hubPagesOf("environments", environmentLatest),
    ...hubPagesOf("months", monthLatest),
    ...hubPagesOf("dates", dateLatest),
  ];

  return [...staticPages, ...hubPages, ...championsleaguePages, ...eventPages];
}

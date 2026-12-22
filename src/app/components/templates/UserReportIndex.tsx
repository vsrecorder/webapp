"use client";

import { useCallback, useMemo } from "react";

import {
  useRefreshOnReportIndexRestore,
  useRestoredReportIndex,
  useScrollBackToReportTile,
} from "@app/hooks/useReportIndexReturn";
import { useSeededResource } from "@app/hooks/useSeededResource";

import { Card, CardBody, Spinner } from "@heroui/react";

import FetchError from "@app/components/molecules/FetchError";
import LinkButton from "@app/components/molecules/LinkButton";
import RecapPeriodTile, {
  gridTileColorIndex,
} from "@app/components/organisms/Report/RecapPeriodTile";
import RecapYearTile from "@app/components/organisms/Report/RecapYearTile";

import { EnvironmentType } from "@app/types/environment";
import { UserStatType } from "@app/types/user_stat";
import { OldestRecordEventDateType } from "@app/types/oldest_record_event_date";
import { UserStatHistoryType, UserStatMonthlyType } from "@app/types/user_stat_history";

import { environmentBadgeImageUrl } from "@app/utils/badgeImage";
import { markReportIndexReturn, reportTileAnchorId } from "@app/utils/reportIndexReturn";
import { selectableEnvironments } from "@app/utils/recapPeriod";
import { lastWeekValue, weekRangeLabel } from "@app/utils/week";
import { EXCLUDE_DEFAULT_MATCHES_QUERY } from "@app/utils/excludeDefaultMatches";
import { currentYearMonth, daysInMonth, yearMonthLabel } from "@app/utils/yearMonth";
import { isFeaturedReportYear, selectableReportYears, yearLabel } from "@app/utils/year";

// 月・環境それぞれの表示上限。古い期間まで無制限に並べても選ぶ意味がないため区切る。
const MAX_TILES_PER_KIND = 6;

// 戻ってきたとき、離れる前の高さを覚えていなかったタイルを置く高さ(ヘッダーのすぐ下)
const RETURN_FALLBACK_TOP = 80;

// 今月・先週のタイルの目印に使うキー(月や環境のタイルは TimelineItem.key)
const HERO_TILE_KEY = "this-month";
const LAST_WEEK_TILE_KEY = "last-week";

type Props = {
  userId: string;
};

// 環境ごとの戦績。記録がある環境だけをタイルに出すために引く
type EnvironmentStat = {
  environment: EnvironmentType;
  stat: UserStatType;
};

// 月と環境を1つの並びに混ぜるため、表示に必要なものだけの形に正規化する。
type TimelineItem = {
  key: string;
  href: string;
  kindLabel: string;
  title: string;
  // 環境のときだけ入る、名前の次の行に置く語
  titleSuffix?: string;
  subtitle: string;
  // 環境のときだけ入る拡張パックの画像URL
  badgeImageUrl?: string;
  // 環境は2列ぶんの横長で置く（正方形だけが並ぶ単調さを崩す）
  isWide?: boolean;
  // 並び替えの基準。月はその月の末日、環境は終了日
  sortAt: number;
};

// 年ごとの戦績。記録がある年だけをタイルに出すために引く
type YearStat = {
  year: string;
  stat: UserStatType;
};

// 入口に並べる材料(月次履歴・環境ごとの戦績・先週の戦績・年ごとの戦績)
type ReportIndexData = {
  history: UserStatMonthlyType[];
  environmentStats: EnvironmentStat[];
  lastWeekStat: UserStatType | null;
  // 新しい年から。この項目が入る前に控えた一覧(戻ってきたときの控え)には無い
  yearStats?: YearStat[];
};

async function fetchReportIndexData(userId: string): Promise<ReportIndexData> {
  // 月次履歴は期間を決め打ちでしか引けない(3months/6months/season)。
  // 今月を hero に回すぶん 6ヶ月では6件に届かず、逆にシーズン開始直後は
  // シーズン側が数ヶ月しか無い。両方引いて和集合にすると、どちらの時期でも埋まる。
  // レギュレーションは絞らない（レポート本体の periodQuery と揃えている）。
  // ここを片方だけ絞るとタイルの戦数・勝率が開いたレポートと食い違う。
  //
  // 不戦勝・不戦敗も同じ理由で、タイルの集計から必ず外す。タイルから開く
  // ふりかえり本体は常に外して集計しているので、ここを揃えないと
  // 同じ月・同じ環境の戦数と勝率がタイルと遷移先で違って見える。
  const [seasonRes, recentRes, environmentsRes, oldestRes, lastWeekRes] =
    await Promise.all([
      fetch(
        `/api/users/${userId}/stat/history?period=season&${EXCLUDE_DEFAULT_MATCHES_QUERY}`,
        { cache: "no-store" },
      ),
      fetch(
        `/api/users/${userId}/stat/history?period=6months&${EXCLUDE_DEFAULT_MATCHES_QUERY}`,
        { cache: "no-store" },
      ),
      fetch(`/api/environments`, { cache: "no-store" }),
      fetch(`/api/users/${userId}/oldest-record-event-date`, { cache: "no-store" }),
      // 先週(月〜日)の戦績。週次レポート通知(P-2)の入口をここにも置く。
      fetch(`/api/users/${userId}/stat?week=${lastWeekValue()}&${EXCLUDE_DEFAULT_MATCHES_QUERY}`, {
        cache: "no-store",
      }),
    ]);

  if (!seasonRes.ok && !recentRes.ok) {
    throw new Error("failed to fetch stat history");
  }

  const seasonData: UserStatHistoryType | null = seasonRes.ok
    ? await seasonRes.json()
    : null;
  const recentData: UserStatHistoryType | null = recentRes.ok
    ? await recentRes.json()
    : null;
  const allEnvironments: EnvironmentType[] = environmentsRes.ok
    ? await environmentsRes.json()
    : [];
  const oldest: OldestRecordEventDateType | null = oldestRes.ok
    ? await oldestRes.json()
    : null;

  // 先週の戦績が引けなくても他のタイルは出す
  const lastWeekStat: UserStatType | null = lastWeekRes.ok ? await lastWeekRes.json() : null;

  // 同じ月が両方に出るので年月をキーに畳む
  const byMonth = new Map<string, UserStatMonthlyType>();
  for (const row of [
    ...(seasonData?.history ?? []),
    ...(recentData?.history ?? []),
  ]) {
    byMonth.set(row.year_month, row);
  }

  const history = [...byMonth.values()];

  /*
   * 環境は「記録期間と重なるか」だけでは、その環境で1戦もしていない場合にも
   * タイルが出てしまう（開くと空のレポートになる）。候補を絞ったうえで
   * 環境ごとの戦績を引き、記録がある環境だけを残す。
   * 月のタイルと同じ「N戦・勝率」を出すためにも、この集計が要る。
   */
  const candidates = selectableEnvironments(
    allEnvironments,
    oldest?.event_date ?? null,
  ).slice(0, MAX_TILES_PER_KIND);

  const stats = await Promise.all(
    candidates.map(async (environment): Promise<EnvironmentStat | null> => {
      try {
        const res = await fetch(
          `/api/users/${userId}/stat?environment_id=${environment.id}&${EXCLUDE_DEFAULT_MATCHES_QUERY}`,
          { cache: "no-store" },
        );
        if (!res.ok) return null;
        return { environment, stat: await res.json() };
      } catch {
        // 1つ引けなくても他のタイルは出す
        return null;
      }
    }),
  );

  const environmentStats = stats.filter(
    (entry): entry is EnvironmentStat =>
      entry !== null && entry.stat.total_matches > 0,
  );

  /*
   * 年のレポート。出す年(12月になった今年と、終わった年)の戦績を引き、記録がある年だけ残す。
   *
   * 応答の year が頼んだ年と一致することも確かめる。上流が古い(year を知らない)と、期間の指定なし
   * として当月の数字が返るので、それを年の戦数として出さない(そのときは年のタイルを出さない)。
   */
  const yearResults = await Promise.all(
    selectableReportYears(oldest?.event_date ?? null).map(
      async (year): Promise<YearStat | null> => {
        try {
          const res = await fetch(
            `/api/users/${userId}/stat?year=${year}&${EXCLUDE_DEFAULT_MATCHES_QUERY}`,
            { cache: "no-store" },
          );
          if (!res.ok) return null;
          const stat: UserStatType = await res.json();
          return stat.year === year ? { year, stat } : null;
        } catch {
          // 1つ引けなくても他のタイルは出す
          return null;
        }
      },
    ),
  );

  const yearStats = yearResults.filter(
    (entry): entry is YearStat => entry !== null && entry.stat.total_matches > 0,
  );

  return { history, environmentStats, lastWeekStat, yearStats };
}

/*
 * バトルレポートの入口（/users/report）。
 *
 * 期間はセレクタで選ばせず、開ける期間そのものをタイルとして並べる。
 * 月と環境は種類で分けず、新しい順の1本の並びにする（環境は終了日を基準にする）。
 * 並ぶのは記録がある月と、記録を始めてから終わった環境だけで、
 * 全期間を機械的に並べることはしない。
 *
 * 年のレポート(12月になった今年と、終わった年)は年に一度の特別な1本なので、
 * その年の12月と翌年の1月は、時系列には混ぜず今月のタイルより上に大きく置く
 * (utils/year の isFeaturedReportYear)。それ以外の時期は、ほかの期間と同じ並びに混ぜる。
 */
export default function TemplateUserReportIndex({ userId }: Props) {
  // 先週の戦績は、先週に記録があるときだけグリッドの先頭に週次のタイルを出すのに使う

  // 各期間のレポートから戻ってきたときの控え。あれば一覧をそこから描き、押したタイルの位置へ戻す
  const restored = useRestoredReportIndex<ReportIndexData>(userId);

  // 入口の材料。失敗時は retry(load)で取り直す
  const {
    data: index,
    loading: isLoading,
    error: hasError,
    retry: load,
  } = useSeededResource(userId, fetchReportIndexData, restored?.data);

  /*
   * 控えから描いたら裏で取り直す。取り直している間も、取り直しに失敗しても控えの一覧を
   * 出し続ける(下の `!index` の条件)。失敗でエラー表示に替えると、戻った位置で見ていた
   * 一覧が消えて先頭へ飛ぶ。控えは直前に見ていたのと同じ一覧なので、出し続けても誤解は生まない
   * (SWR の自動再検証の失敗と同じ扱い)。
   */
  useRefreshOnReportIndexRestore(restored, load);
  useScrollBackToReportTile(restored, index !== null, RETURN_FALLBACK_TOP);

  // タイルから各期間のレポートへ進む直前に、今の一覧と押したタイルの高さを控える
  const markReturn = useCallback(
    (tileKey: string) => {
      if (!index) return;
      markReportIndexReturn({ userId, anchorId: reportTileAnchorId(tileKey), data: index });
    },
    [userId, index],
  );
  const history = useMemo(() => index?.history ?? [], [index]);
  const environmentStats = useMemo(() => index?.environmentStats ?? [], [index]);
  const lastWeekStat = index?.lastWeekStat ?? null;
  const yearStats = useMemo(() => index?.yearStats ?? [], [index]);

  // いちばん上に大きく出す年(その年の12月と翌年の1月だけ)。無ければ null
  const featuredYear = useMemo(
    () => yearStats.find(({ year }) => isFeaturedReportYear(year)) ?? null,
    [yearStats],
  );

  const thisMonth = currentYearMonth();

  const thisMonthRow = useMemo(
    () => history.find((row) => row.year_month === thisMonth) ?? null,
    [history, thisMonth],
  );

  // 今月を除いた月と環境を、新しい順の1本の並びにする。
  // 月はその月の末日、環境は終了日を基準に並べる。
  const timeline = useMemo<TimelineItem[]>(() => {
    const months: TimelineItem[] = history
      .filter((row) => row.year_month !== thisMonth && row.total_matches > 0)
      .sort((a, b) => b.year_month.localeCompare(a.year_month))
      .slice(0, MAX_TILES_PER_KIND)
      .map((row) => {
        const [year, month] = row.year_month.split("-").map(Number);
        return {
          key: `month-${row.year_month}`,
          href: `/users/report/${row.year_month}`,
          kindLabel: "MONTHLY",
          title: yearMonthLabel(row.year_month),
          subtitle: `${row.total_matches}戦 ・ 勝率 ${(row.win_rate * 100).toFixed(1)}%`,
          sortAt: new Date(year, month - 1, daysInMonth(row.year_month)).getTime(),
        };
      });

    // 取得時に「記録がある環境」だけへ絞ってあるので、ここでは並べるだけ
    const envs: TimelineItem[] = environmentStats.map(({ environment, stat }) => ({
      key: `env-${environment.id}`,
      href: `/users/report/environments/${environment.id}`,
      kindLabel: "ENVIRONMENT",
      title: `『${environment.title}』`,
      titleSuffix: "環境",
      subtitle: `${stat.total_matches}戦 ・ 勝率 ${(stat.win_rate * 100).toFixed(1)}%`,
      badgeImageUrl: environmentBadgeImageUrl(environment.id),
      isWide: true,
      sortAt: new Date(environment.to_date).getTime(),
    }));

    // 大きく出す年以外の年。その年の末日を基準に、月や環境と同じ並びに混ぜる
    const years: TimelineItem[] = yearStats
      .filter((entry) => entry !== featuredYear)
      .map(({ year, stat }) => ({
        key: `year-${year}`,
        href: `/users/report/years/${year}`,
        kindLabel: "ANNUAL",
        title: `${yearLabel(year)}のまとめ`,
        subtitle: `${stat.total_matches}戦 ・ 勝率 ${(stat.win_rate * 100).toFixed(1)}%`,
        isWide: true,
        sortAt: new Date(Number(year), 11, 31).getTime(),
      }));

    return [...months, ...envs, ...years].sort((a, b) => b.sortAt - a.sortAt);
  }, [history, thisMonth, environmentStats, yearStats, featuredYear]);

  // 画像を持つのは環境のタイルだけで、並びの先頭に来るその1枚が LCP になる。
  // 遅延読み込みのままだと表示が遅れるため、先頭の1枚だけ即時読み込みにする。
  const eagerImageKey = useMemo(
    () => timeline.find((item) => item.badgeImageUrl)?.key ?? null,
    [timeline],
  );

  // 先週に1戦以上あるときだけ出す（記録の無い週のタイルを開いても空になるだけのため）
  const lastWeek = lastWeekValue();
  const lastWeekTile =
    lastWeekStat && lastWeekStat.total_matches > 0 ? lastWeekStat : null;

  const hasAnything =
    (thisMonthRow?.total_matches ?? 0) > 0 ||
    timeline.length > 0 ||
    lastWeekTile !== null ||
    yearStats.length > 0;

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 pt-4 pb-6">

      {hasError && !index ? (
        <Card className="shadow-md">
          <CardBody className="py-10">
            <FetchError message="バトルレポートを取得できませんでした" onRetry={load} />
          </CardBody>
        </Card>
      ) : isLoading && !index ? (
        <div className="flex flex-col items-center justify-center gap-2 py-24">
          <Spinner size="sm" />
          <span className="text-[0.6875rem] text-default-400">
            バトルレポートを集めています
          </span>
        </div>
      ) : (
        <>
          {/* 見出しと今月のタイルは1つの塊にする。
              見出しだけを素の文字で離して置くと、下のタイル群から浮いて見える。 */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <h1 className="text-2xl font-black leading-none tracking-tight text-foreground">
                バトルレポート
              </h1>
              <p className="text-xs leading-relaxed text-default-400">
                週毎・月毎・環境毎・年毎の戦績を、画像にしてシェアできます
              </p>
            </div>

            {/* 年のレポート。その年の12月と翌年の1月だけ、今月より上に大きく置く */}
            {featuredYear && (
              <RecapYearTile
                href={`/users/report/years/${featuredYear.year}`}
                id={reportTileAnchorId(`year-${featuredYear.year}`)}
                onNavigate={() => markReturn(`year-${featuredYear.year}`)}
                year={featuredYear.year}
                subtitle={`${featuredYear.stat.total_matches}戦 ・ 勝率 ${(featuredYear.stat.win_rate * 100).toFixed(1)}%`}
              />
            )}

            {/* 今月は必ず先頭に大きく置く。記録が無くても入口は見せる */}
            <RecapPeriodTile
              variant="hero"
              href={`/users/report/${thisMonth}`}
              id={reportTileAnchorId(HERO_TILE_KEY)}
              onNavigate={() => markReturn(HERO_TILE_KEY)}
              colorIndex={0}
              kindLabel="MONTHLY REPORT"
              title={yearMonthLabel(thisMonth)}
              subtitle={
                thisMonthRow && thisMonthRow.total_matches > 0
                  ? `${thisMonthRow.total_matches}戦 ・ 勝率 ${(thisMonthRow.win_rate * 100).toFixed(1)}%`
                  : "まだ対戦がありません"
              }
            />
          </div>

          {(timeline.length > 0 || lastWeekTile) && (
            <div className="grid grid-cols-2 gap-3">
              {/* 先週は月や環境より新しいので、並びの先頭に横長で置く */}
              {lastWeekTile && (
                <RecapPeriodTile
                  href={`/users/report/weeks/${lastWeek}`}
                  id={reportTileAnchorId(LAST_WEEK_TILE_KEY)}
                  onNavigate={() => markReturn(LAST_WEEK_TILE_KEY)}
                  variant="wide"
                  colorIndex={gridTileColorIndex(0)}
                  kindLabel="WEEKLY REPORT"
                  title={`${weekRangeLabel(lastWeek)}の週`}
                  subtitle={`先週 ・ ${lastWeekTile.total_matches}戦 ・ 勝率 ${(lastWeekTile.win_rate * 100).toFixed(1)}%`}
                />
              )}
              {timeline.map((item, index) => (
                <RecapPeriodTile
                  key={item.key}
                  href={item.href}
                  id={reportTileAnchorId(item.key)}
                  onNavigate={() => markReturn(item.key)}
                  variant={item.isWide ? "wide" : "tile"}
                  // 先週のタイルがあるときは1つずらし、隣り合う面が同じ色にならないようにする
                  colorIndex={gridTileColorIndex(index + (lastWeekTile ? 1 : 0))}
                  kindLabel={item.kindLabel}
                  title={item.title}
                  titleSuffix={item.titleSuffix}
                  subtitle={item.subtitle}
                  badgeImageUrl={item.badgeImageUrl}
                  eagerImage={item.key === eagerImageKey}
                />
              ))}
            </div>
          )}

          {!hasAnything && (
            <Card className="shadow-md">
              <CardBody className="flex flex-col gap-4 p-6">
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-black text-foreground">
                    レポートにする記録がまだありません
                  </span>
                  <span className="text-[0.6875rem] leading-relaxed text-default-500">
                    勝敗と相手のデッキだけなら10秒で残せます。1戦記録すると、その月の
                    レポートが作られます。
                  </span>
                </div>
                <LinkButton href="/records/quick" color="primary" className="w-full">
                  10秒で1戦を記録する
                </LinkButton>
              </CardBody>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

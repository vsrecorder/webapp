"use client";

import { useCallback, useMemo, useState } from "react";

import { Card, CardBody, Tabs, Tab } from "@heroui/react";

import FetchErrorBox from "@app/components/molecules/FetchErrorBox";
import UserStatPanelSkeleton from "@app/components/organisms/UserStat/Skeleton/UserStatPanelSkeleton";
import UserStatSummary from "@app/components/molecules/UserStat/UserStatSummary";
import UserStatShareCard from "@app/components/organisms/UserStat/UserStatShareCard";
import PanelShareModal from "@app/components/organisms/Share/PanelShareModal";
import PanelShareButton from "@app/components/organisms/Share/PanelShareButton";
import { buildUserStatPostText } from "@app/utils/panelPostText";

import { EnvironmentType } from "@app/types/environment";
import { StandardRegulationType } from "@app/types/standard_regulation";
import { DEFAULT_REGULATION_ID, regulationDisplay } from "@app/types/regulation";
import RegulationSegmentedControl from "@app/components/molecules/RegulationSegmentedControl";
import { ChampionshipSeriesType } from "@app/types/championship_series";
import { useSeededResource } from "@app/hooks/useSeededResource";
import { UserStatType } from "@app/types/user_stat";
import {
  getCurrentYearMonth,
  generateYearMonthOptions,
} from "@app/utils/yearMonthOptions";
import {
  seasonOptionsFromChampionshipSeries,
  currentSeasonValue,
} from "@app/utils/season";
import ExcludeDefaultMatchesToggle from "@app/components/molecules/ExcludeDefaultMatchesToggle";
import { useExcludeDefaultMatches } from "@app/hooks/useExcludeDefaultMatches";
import { useStatsRevision } from "@app/utils/statsClient";
import {
  DEFAULT_EXCLUDE_DEFAULT_MATCHES,
  excludeDefaultMatchesParam,
} from "@app/utils/excludeDefaultMatches";

type FilterMode = "month" | "environment" | "season" | "regulation";

type Props = {
  userId: string;
  environments: EnvironmentType[];
  currentEnvironmentId?: string;
  standardRegulations: StandardRegulationType[];
  championshipSeries: ChampionshipSeriesType[];
  userCreatedAt?: string;
  // セクション見出し。パネル自身が見出し行を描画し、その右端にシェアボタンを置く。
  sectionTitle: string;
  /*
   * サーバ描画(dashboardServer)で取った戦績と、それを取ったときの対戦環境。
   * 初期表示の絞り込み(対戦環境 × 既定レギュレーション)と一致するときだけ初期値として使う。
   * 絞り込みを変えれば通常どおり取り直す。
   */
  initialStat?: UserStatType;
  initialStatEnvironmentId?: string;
  /*
   * 不戦勝・不戦敗を外すかの、サーバが cookie から読んだ値(utils/excludeDefaultMatches)。
   * localStorage を読めるまでの最初の描画に使う。initialStat もこの条件で取ってある。
   */
  initialExcludeDefaultMatches?: boolean;
};

export default function UserStatPanel({
  userId,
  environments,
  currentEnvironmentId,
  standardRegulations,
  championshipSeries,
  userCreatedAt,
  sectionTitle,
  initialStat,
  initialStatEnvironmentId,
  initialExcludeDefaultMatches,
}: Props) {
  const [filterMode, setFilterMode] = useState<FilterMode>("environment");
  const [yearMonth, setYearMonth] = useState<string>(getCurrentYearMonth);
  const [environmentId, setEnvironmentId] = useState<string>(
    currentEnvironmentId ?? environments[0]?.id ?? "",
  );
  const [season, setSeason] = useState<string>(() =>
    currentSeasonValue(championshipSeries),
  );
  const [standardRegulationId, setStandardRegulationId] = useState<string>(
    standardRegulations[0]?.id ?? "",
  );

  // レギュレーション区分(スタンダード/エクストラ/殿堂/その他)。期間の絞り込みとは直交する軸で、
  // 既定はスタンダード(レギュレーションが混ざった数字を初期表示しない)。
  const [regulationId, setRegulationId] = useState<number>(DEFAULT_REGULATION_ID);
  // シェアモーダルの開閉
  const [shareOpen, setShareOpen] = useState(false);

  // 不戦勝・不戦敗を集計から外すか(トレーナー情報パネルと共有の設定)
  const [excludeDefaultMatches, toggleExcludeDefaultMatches] = useExcludeDefaultMatches(
    initialExcludeDefaultMatches,
  );

  const yearMonthOptions = generateYearMonthOptions(userCreatedAt);
  const seasonOptions = seasonOptionsFromChampionshipSeries(championshipSeries);

  /*
   * 取得の鍵は絞り込みそのもの(クエリ文字列)。絞り込みを変えれば鍵が変わり、取り直される。
   * 同じ絞り込みに戻したときは、直前に取った値がそのまま出る。
   */
  const query = useMemo(() => {
    const params = new URLSearchParams();
    params.set("regulation_id", String(regulationId));
    params.set(
      "exclude_default_matches",
      excludeDefaultMatchesParam(excludeDefaultMatches),
    );
    if (filterMode === "month" && yearMonth) {
      params.set("year_month", yearMonth);
    } else if (filterMode === "environment" && environmentId) {
      params.set("environment_id", environmentId);
    } else if (filterMode === "season" && season) {
      params.set("season", season);
    } else if (filterMode === "regulation" && standardRegulationId) {
      params.set("standard_regulation_id", standardRegulationId);
    }
    return params.toString();
  }, [
    filterMode,
    yearMonth,
    environmentId,
    season,
    standardRegulationId,
    regulationId,
    excludeDefaultMatches,
  ]);

  const fetchStat = useCallback(
    async (key: string): Promise<UserStatType> => {
      const res = await fetch(`/api/users/${userId}/stat?${key}`, { cache: "no-store" });

      if (!res.ok) {
        throw new Error("Failed to fetch");
      }

      return (await res.json()) as UserStatType;
    },
    [userId],
  );

  const statsRevision = useStatsRevision();
  // サーバ値が使えるのは「初期表示の絞り込みのまま」のときだけ。
  // 対戦環境で絞り、レギュレーションが既定で、環境がサーバの取得時と同じ場合に限る。
  // 不戦勝・不戦敗の扱いも同様で、サーバが取ったときの条件(cookie 由来)と一致するときだけ使う。
  const canUseInitialStat =
    filterMode === "environment" &&
    regulationId === DEFAULT_REGULATION_ID &&
    environmentId !== "" &&
    environmentId === initialStatEnvironmentId &&
    excludeDefaultMatches ===
      (initialExcludeDefaultMatches ?? DEFAULT_EXCLUDE_DEFAULT_MATCHES);

  const {
    data: stat,
    loading: isLoading,
    error: statError,
    retry: retryStat,
  } = useSeededResource(query, fetchStat, canUseInitialStat ? initialStat : undefined, {
    // 集計に入る記録が変わったら取り直す(絞り込みを変えていると、ページの描き直しでは直らない)
    refreshKey: statsRevision,
  });

  /*
   * 取得に失敗したか(絞り込みごとに覚える)。
   * 失敗したまま stat を null で描くと、UserStatSummary は「対戦記録 0 / 勝利 0 / 敗北 0」を
   * 並べてしまい、まだ記録が無いユーザーと見分けが付かない。数字の代わりに取り直しを出す。
   * 取り直しを始めると error は false に戻るので、成功するまでは立てたままにする。
   */
  const [failedQuery, setFailedQuery] = useState<string | null>(null);
  const statFailed = failedQuery !== null && failedQuery === query;
  if (statError && stat === null && !statFailed) {
    setFailedQuery(query);
  } else if (statFailed && stat !== null) {
    setFailedQuery(null);
  }


  // 「環境」と「レギュレーションマーク」はスタンダードのカードプールを前提にした区切りのため、
  // エクストラ・殿堂では月次とシーズンだけを出す。
  const isStandardRegulation = regulationId === DEFAULT_REGULATION_ID;

  const filterTabs: { key: FilterMode; title: string }[] = [
    { key: "month", title: "月次" },
    ...(isStandardRegulation
      ? [{ key: "environment" as FilterMode, title: "環境" }]
      : []),
    { key: "season", title: "シーズン" },
    ...(isStandardRegulation
      ? [{ key: "regulation" as FilterMode, title: "レギュレーションマーク" }]
      : []),
  ];

  // レギュレーションを切り替えると選べる集計タブも変わるため、集計の選択もそれに合わせる。
  //  ・スタンダードへ戻したとき: 既定の集計である環境へ戻す。
  //  ・エクストラ・殿堂へ切り替えたとき: 消えるタブ(環境・レギュレーションマーク)を選んだ
  //    ままだと、その条件で集計され続けてしまうためシーズンへ寄せる
  //    (エクストラ・殿堂でも母数を確保しやすい区切り)。
  const handleRegulationChange = (nextRegulationId: number) => {
    setRegulationId(nextRegulationId);

    if (nextRegulationId === DEFAULT_REGULATION_ID) {
      setFilterMode("environment");
      return;
    }

    if (filterMode === "environment" || filterMode === "regulation") {
      setFilterMode("season");
    }
  };

  const periodFilterLabel =
    filterMode === "month"
      ? (yearMonthOptions.find((o) => o.value === yearMonth)?.label ?? yearMonth)
      : filterMode === "environment"
        ? `『${environments.find((e) => e.id === environmentId)?.title ?? ""}』`
        : filterMode === "season"
          ? (seasonOptions.find((o) => o.value === season)?.label ?? season)
          : `『${standardRegulations.find((r) => r.id === standardRegulationId)?.marks ?? ""}』`;

  // レギュレーションはパネル上のセグメントで選ぶが、シェア画像には写らない。
  // 既定のスタンダード以外を見ているときは、何のレギュレーションの数字か分かるよう添える。
  const filterLabel =
    regulationId === DEFAULT_REGULATION_ID
      ? periodFilterLabel
      : `${periodFilterLabel}(${regulationDisplay(regulationId).name})`;

  // セクション見出し行。タイトルを左、シェアボタンを右端に置く（ダッシュボードの
  // 「対戦環境データ」の見出し行と同じ配置ルール）。ローディング中・集計が無い間は
  // 画像に載せる中身が無いためシェアを押させない。
  const header = (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-sm font-bold text-default-700">{sectionTitle}</h2>
      <PanelShareButton
        isDisabled={isLoading || stat === null}
        onPress={() => setShareOpen(true)}
      />
    </div>
  );

  if (isLoading && !stat && !statFailed) {
    return (
      <>
        {header}
        <UserStatPanelSkeleton />
      </>
    );
  }

  return (
    <>
      {header}
      <Card>
        <CardBody className="gap-4 p-4">
          {/* レギュレーション区分の絞り込み(期間の絞り込みとは独立に効く) */}
          <RegulationSegmentedControl
            regulationId={regulationId}
            onChange={handleRegulationChange}
          />

          {/* フィルタータブ */}
          <Tabs
            fullWidth
            size="sm"
            selectedKey={filterMode}
            onSelectionChange={(key) => setFilterMode(key as FilterMode)}
            classNames={{
              tab: "h-7",
              tabContent: "font-bold text-xs",
            }}
          >
            {filterTabs.map((tab) => (
              <Tab key={tab.key} title={tab.title} />
            ))}
          </Tabs>

          {/* セレクタ */}
          <div className="relative">
            <select
              name="user-stat-period"
              value={
                filterMode === "month"
                  ? yearMonth
                  : filterMode === "environment"
                    ? environmentId
                    : filterMode === "season"
                      ? season
                      : standardRegulationId
              }
              onChange={(e) => {
                if (filterMode === "month") {
                  setYearMonth(e.target.value);
                } else if (filterMode === "environment") {
                  setEnvironmentId(e.target.value);
                } else if (filterMode === "season") {
                  setSeason(e.target.value);
                } else {
                  setStandardRegulationId(e.target.value);
                }
              }}
              className="w-full appearance-none rounded-xl border border-default-200 bg-default-100 px-4 py-2.5 pr-10 text-sm font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {filterMode === "month"
                ? yearMonthOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))
                : filterMode === "environment"
                  ? environments.map((env) => (
                      <option key={env.id} value={env.id}>
                        『{env.title}』
                      </option>
                    ))
                  : filterMode === "season"
                    ? seasonOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))
                    : standardRegulations.map((reg) => (
                        <option key={reg.id} value={reg.id}>
                          『{reg.marks}』
                        </option>
                      ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-default-400 text-xs">
              ▼
            </span>
          </div>


          {/* 期間ラベル */}
          <p className="text-center text-xs text-default-400 -mt-2">{filterLabel} の戦績</p>

          {/* 統計グリッドと勝率。取得できなかったときは 0 を並べず、ここだけ取り直させる
              (絞り込みのタブ・セレクタは操作できるまま残す) */}
          {statFailed ? (
            /* 高さは正常時の数値グリッドに合わせる。UserStatSummary は断片(Fragment)で
               CardBody の gap-4 に直接並ぶため、型枠の中でも同じ gap で積んでおく */
            <FetchErrorBox
              sizer={
                <div className="flex flex-col gap-4">
                  <UserStatSummary stat={stat} isLoading={false} />
                </div>
              }
              message="戦績を取得できませんでした"
              onRetry={retryStat}
              isRetrying={isLoading}
              compact
            />
          ) : (
            <UserStatSummary stat={stat} isLoading={isLoading} />
          )}

          {/* 不戦勝・不戦敗の扱い。効く先(試合数・勝敗・勝率)のすぐ下に置く。
              余白は CardBody の gap-4 に任せる */}
          <ExcludeDefaultMatchesToggle
            excluded={excludeDefaultMatches}
            onToggle={toggleExcludeDefaultMatches}
          />
        </CardBody>
      </Card>

      <PanelShareModal
        isOpen={shareOpen}
        onOpenChange={() => setShareOpen((open) => !open)}
        onClose={() => setShareOpen(false)}
        description="戦績分析を画像にして、ポスト文と一緒にシェアできます。"
        postText={buildUserStatPostText(filterLabel, stat)}
        filenamePrefix="user_stat"
      >
        {() => (
          <UserStatShareCard
            filterLabel={filterLabel}
            stat={stat}
            excludeDefaultMatches={excludeDefaultMatches}
          />
        )}
      </PanelShareModal>
    </>
  );
}

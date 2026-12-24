"use client";

import { useEffect, useState } from "react";

import { useSession } from "next-auth/react";
import { Tab, Tabs } from "@heroui/react";

import { EnvironmentType } from "@app/types/environment";
import { StandardRegulationType } from "@app/types/standard_regulation";
import { DEFAULT_REGULATION_ID } from "@app/types/regulation";
import RegulationSegmentedControl from "@app/components/molecules/RegulationSegmentedControl";
import { ChampionshipSeriesType } from "@app/types/championship_series";
import { OpponentDeckUsageStatType } from "@app/types/opponent_deck_usage_stat";
import {
  getCurrentYearMonth,
  generateYearMonthOptions,
} from "@app/utils/yearMonthOptions";
import {
  seasonOptionsFromChampionshipSeries,
  currentSeasonValue,
} from "@app/utils/season";
import { todayJSTDateString } from "@app/utils/date";
import { EXCLUDE_DEFAULT_MATCHES_QUERY } from "@app/utils/excludeDefaultMatches";
import { useStatsRevision } from "@app/utils/statsClient";
import OpponentDeckDistributionChart from "@app/components/organisms/DeckUsage/OpponentDeckDistributionChart";
import { CHART_BOX_NORMAL } from "@app/components/organisms/DeckUsage/pieChartLayout";
import FetchError from "@app/components/molecules/FetchError";
import { useFittedTabList } from "@app/hooks/useFittedTabList";
import useOldestRecordEventDate from "@app/hooks/useOldestRecordEventDate";

type PeriodMode = "all" | "month" | "environment" | "season" | "regulation";

// 期間セレクター(月次/環境/シーズン/レギュ)と「全期間」の枠で共通のスタイル。
// 「全期間」だけ選択肢が無いが、ここを揃えないとその分だけグラフの描画位置が上へずれる。
const PERIOD_FIELD_CLASS =
  "w-full rounded-xl border border-default-200 bg-default-100 px-4 py-2.5 text-sm font-bold leading-5";

type Props = {
  deckId: string;
  // モーダル内で表示する場合のみ true。円グラフの入場アニメを開き切ってから再生し直す。
  // ページ内（デッキ詳細のインライン表示）では不要なので既定 false。
  inModal?: boolean;
  // true の間はデータが揃っていてもローディング表示を出し続ける。
  // モーダルの入場アニメーション中にチャート・凡例の実体化(大きなコミット)が走ると
  // シートの動きが止まるため、着地までの間これを立てて実体化を遅延させる。
  holdSkeleton?: boolean;
};

// 「登録デッキの詳細」から、そのデッキで対戦した相手のデッキ分布・勝率を確認するための分析パネル。
// ダッシュボードの分析(OpponentDeckUsagePanel)と同じ期間フィルタ(月次/環境/シーズン/レギュレーション)に加え、
// デッキ単位ならではの「全期間」も用意する。
export default function DeckOpponentAnalysisPanel({
  deckId,
  inModal = false,
  holdSkeleton = false,
}: Props) {
  const { data: session } = useSession();
  const userId = session?.user?.id;

  const [periodMode, setPeriodMode] = useState<PeriodMode>("all");
  // タブの列は、収まっている間だけスクロールの箱でなくす(はみ出す幅の端末では横に送れるようにする)
  const { tabListRef, tabListFitClass } = useFittedTabList();
  const [yearMonth, setYearMonth] = useState<string>(getCurrentYearMonth);
  const [environments, setEnvironments] = useState<EnvironmentType[]>([]);
  const [environmentId, setEnvironmentId] = useState<string>("");
  const [standardRegulations, setStandardRegulations] = useState<
    StandardRegulationType[]
  >([]);
  const [standardRegulationId, setStandardRegulationId] = useState<string>("");

  // レギュレーション区分(スタンダード/エクストラ/殿堂/その他)。期間の絞り込みとは直交する軸で、
  // 既定はスタンダード(レギュレーションが混ざった数字を初期表示しない)。
  const [regulationId, setRegulationId] = useState<number>(DEFAULT_REGULATION_ID);
  const [championshipSeries, setChampionshipSeries] = useState<ChampionshipSeriesType[]>(
    [],
  );
  const [season, setSeason] = useState<string>("");
  const [stat, setStat] = useState<OpponentDeckUsageStatType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // 取得に失敗したか。失敗時は集計を捨ててエラー表示に切り替える
  // (前の期間の数字が新しい期間ラベルのまま残ると、別の期間の集計として読めてしまう)
  const [isError, setIsError] = useState(false);
  // 「再読み込み」で取り直すためのキー。増やすと取得のeffectが走り直す
  const [reloadKey, setReloadKey] = useState(0);
  // 集計に入る記録が変わったら取り直す(この画面の上に開いた記録情報モーダルでの変更。utils/statsClient)
  const statsRevision = useStatsRevision();

  const seasonOptions = seasonOptionsFromChampionshipSeries(championshipSeries);

  // 「月次」の選択肢は、このデッキで実際に記録されている最も古い対戦のevent_dateを起点にする。
  // 取得前・取得失敗時は直近12ヶ月にフォールバックする。
  const oldestEventDate = useOldestRecordEventDate(userId, deckId);
  const yearMonthOptions = generateYearMonthOptions(oldestEventDate ?? undefined);

  // 環境一覧はフィルタの選択肢としてのみ使うため、初回に一度だけ取得する。
  // 併せて「今日時点の環境」も取得し、環境フィルタの初期選択に使う。
  useEffect(() => {
    let cancelled = false;

    async function fetchEnvironments() {
      try {
        // JSTの暦日で問い合わせる。toISOString() で切るとUTCへ寄るため、
        // JSTの0:00〜9:00に開いたときだけ前日の環境が初期選択されてしまう。
        const today = todayJSTDateString();
        const [listRes, currentRes] = await Promise.all([
          fetch("/api/environments", { cache: "no-store" }),
          fetch(`/api/environments?date=${today}`, { cache: "no-store" }),
        ]);
        if (cancelled) return;

        const data: EnvironmentType[] = listRes.ok ? await listRes.json() : [];
        const current: EnvironmentType | null = currentRes.ok
          ? await currentRes.json()
          : null;
        if (cancelled) return;

        setEnvironments(data);
        setEnvironmentId((prev) => prev || (current?.id ?? data[0]?.id ?? ""));
      } catch (e) {
        console.error(e);
      }
    }

    fetchEnvironments();
    return () => {
      cancelled = true;
    };
  }, []);

  // レギュレーション一覧・シーズン一覧もフィルタの選択肢としてのみ使うため、初回に一度だけ取得する。
  useEffect(() => {
    let cancelled = false;

    async function fetchRegulationsAndSeries() {
      try {
        const [regulationsRes, seriesRes] = await Promise.all([
          fetch("/api/standard_regulations", { cache: "no-store" }),
          fetch("/api/championship_series", { cache: "no-store" }),
        ]);
        if (cancelled) return;

        const regulations: StandardRegulationType[] = regulationsRes.ok
          ? await regulationsRes.json()
          : [];
        const series: ChampionshipSeriesType[] = seriesRes.ok
          ? await seriesRes.json()
          : [];
        if (cancelled) return;

        setStandardRegulations(regulations);
        setStandardRegulationId((prev) => prev || (regulations[0]?.id ?? ""));
        setChampionshipSeries(series);
        setSeason((prev) => prev || currentSeasonValue(series));
      } catch (e) {
        console.error(e);
      }
    }

    fetchRegulationsAndSeries();
    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * 集計の取得条件。いま選んでいる期間で実際に使う値だけを載せる。
   *
   * 取り直しはこの文字列が変わったときだけにする。以前は環境・シーズン・レギュレーションの
   * 値そのものを取り直しの条件にしていたため、「全期間」のままでも、開いた直後に選択肢の
   * 一覧が届いて初期値が入るたびに同じ集計を取り直していた(1回開くと同じ要求が3本出ていた)。
   */
  const statQuery = (() => {
    // 勝率・対戦数は不戦勝・不戦敗を外して集計する(utils/excludeDefaultMatches)
    const params = new URLSearchParams(EXCLUDE_DEFAULT_MATCHES_QUERY);
    params.set("deck_id", deckId);
    params.set("regulation_id", String(regulationId));
    if (periodMode === "month" && yearMonth) {
      params.set("year_month", yearMonth);
    } else if (periodMode === "environment" && environmentId) {
      params.set("environment_id", environmentId);
    } else if (periodMode === "season" && season) {
      params.set("season", season);
    } else if (periodMode === "regulation" && standardRegulationId) {
      params.set("standard_regulation_id", standardRegulationId);
    }
    return params.toString();
  })();

  useEffect(() => {
    if (!userId || !deckId) return;
    let cancelled = false;

    async function fetchStat() {
      setIsLoading(true);
      try {
        const res = await fetch(
          `/api/users/${userId}/opponent-deck-usage?${statQuery}`,
          { cache: "no-store" },
        );

        if (!res.ok) {
          if (!cancelled) {
            setStat(null);
            setIsError(true);
          }
          return;
        }

        const data: OpponentDeckUsageStatType = await res.json();
        if (!cancelled) {
          setStat(data);
          setIsError(false);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          setStat(null);
          setIsError(true);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchStat();
    return () => {
      cancelled = true;
    };
  }, [userId, deckId, statQuery, reloadKey, statsRevision]);

  // 「環境」と「レギュレーションマーク」はスタンダードのカードプールを前提にした
  // 区切りのため、
  // エクストラ・殿堂では全期間・月次・シーズンだけを出す。
  const isStandardRegulation = regulationId === DEFAULT_REGULATION_ID;

  const periodTabs: { key: PeriodMode; title: string }[] = [
    { key: "all", title: "全期間" },
    { key: "month", title: "月次" },
    ...(isStandardRegulation
      ? [{ key: "environment" as PeriodMode, title: "環境" }]
      : []),
    { key: "season", title: "シーズン" },
    ...(isStandardRegulation
      ? [{ key: "regulation" as PeriodMode, title: "レギュレーションマーク" }]
      : []),
  ];

  // レギュレーションを切り替えると選べる集計タブも変わるため、集計の選択もそれに合わせる。
  // このパネルの既定は全期間なので、消えるタブ(環境・レギュ)を選んでいた場合も
  // スタンダードへ戻した場合も、全期間へ戻す。
  const handleRegulationChange = (nextRegulationId: number) => {
    setRegulationId(nextRegulationId);

    if (
      nextRegulationId === DEFAULT_REGULATION_ID ||
      periodMode === "environment" ||
      periodMode === "regulation"
    ) {
      setPeriodMode("all");
    }
  };

  const decks = stat?.decks ?? [];

  return (
    <div className="flex flex-col gap-3">
      {/* 期間フィルタ。スクロールしても常に見えるよう、モーダル本文の先頭に固定する */}
      <div className="sticky top-0 z-10 bg-content1 pb-1">
        {/* レギュレーション区分の絞り込み(期間の絞り込みとは独立に効く) */}
        <div className="pb-1.5">
          <RegulationSegmentedControl
            regulationId={regulationId}
            onChange={handleRegulationChange}
          />
        </div>

        {/* fullWidth で等幅に配分し、タブ内の余白と文字サイズを詰めて画面幅へ収める。
            「レギュレーションマーク」は等幅1枠に収まらないため、このタブだけ
            2行に折り返して高さを揃える（他のタブは whitespace-nowrap で1行のまま）。 */}
        <Tabs
          fullWidth
          size="sm"
          ref={tabListRef}
          selectedKey={periodMode}
          onSelectionChange={(key) => setPeriodMode(key as PeriodMode)}
          classNames={{
            base: "w-full",
            // 収まっている間は、HeroUI 既定の overflow-x-scroll を打ち消す(useFittedTabList)。
            // overflow の指定を持つのにはみ出していない要素は、モーダルの中(対戦相手の分析)では
            // iOS でその上から始めたスワイプを react-aria(usePreventScroll)が止める。
            // タブとタブの隙間に指を置くと一覧が縦に動かなかった(他のモーダルのタブと同じ対策)。
            // 幅 320px ほどの端末では「レギュレーションマーク」まで収まらないので、そのときは横に送れるようにする
            tabList: `w-full ${tabListFitClass}`,
            tab: "h-9 px-0.5",
            tabContent: "font-bold text-[0.6875rem] leading-tight",
          }}
        >
          {periodTabs.map((tab) => (
            <Tab key={tab.key} title={tab.title} />
          ))}
        </Tabs>
      </div>

      <div className="flex flex-col gap-3 px-1">
        {periodMode === "all" && (
          // 「全期間」は絞り込む対象が無いためセレクターを持たない。
          // 他タブと同じ位置にグラフを描くため、同じ寸法の枠だけを置く（操作できないので▼は出さない）。
          <div
            className={`${PERIOD_FIELD_CLASS} cursor-default select-none text-center text-default-500`}
          >
            全期間
          </div>
        )}

        {periodMode === "month" && (
          <div className="relative">
            <select
              name="deck-opponent-year-month"
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
              className={`${PERIOD_FIELD_CLASS} appearance-none pr-10 text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50`}
            >
              {yearMonthOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-default-400 text-xs">
              ▼
            </span>
          </div>
        )}

        {periodMode === "environment" && (
          <div className="relative">
            <select
              name="deck-opponent-environment"
              value={environmentId}
              onChange={(e) => setEnvironmentId(e.target.value)}
              className={`${PERIOD_FIELD_CLASS} appearance-none pr-10 text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50`}
            >
              {environments.map((env) => (
                <option key={env.id} value={env.id}>
                  『{env.title}』
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-default-400 text-xs">
              ▼
            </span>
          </div>
        )}

        {periodMode === "season" && (
          <div className="relative">
            <select
              name="deck-opponent-season"
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              className={`${PERIOD_FIELD_CLASS} appearance-none pr-10 text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50`}
            >
              {seasonOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-default-400 text-xs">
              ▼
            </span>
          </div>
        )}

        {periodMode === "regulation" && (
          <div className="relative">
            <select
              name="deck-opponent-regulation"
              value={standardRegulationId}
              onChange={(e) => setStandardRegulationId(e.target.value)}
              className={`${PERIOD_FIELD_CLASS} appearance-none pr-10 text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50`}
            >
              {standardRegulations.map((reg) => (
                <option key={reg.id} value={reg.id}>
                  『{reg.marks}』
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-default-400 text-xs">
              ▼
            </span>
          </div>
        )}

        {/* 期間ラベル */}
        <p className="text-center text-xs text-default-400 -mt-1">
          {periodMode === "month"
            ? (yearMonthOptions.find((o) => o.value === yearMonth)?.label ?? yearMonth)
            : periodMode === "environment"
              ? `『${environments.find((e) => e.id === environmentId)?.title ?? ""}』環境`
              : periodMode === "season"
                ? (seasonOptions.find((o) => o.value === season)?.label ?? season)
                : periodMode === "regulation"
                  ? `『${standardRegulations.find((r) => r.id === standardRegulationId)?.marks ?? ""}』`
                  : "全期間"}
          の対戦相手のデッキ分析
        </p>

        {isError && !holdSkeleton ? (
          // 読み込み中・空状態・グラフと同じ高さの枠に収める(差し替わりで下がずれないように)
          <div
            className="flex items-center justify-center"
            style={{ height: CHART_BOX_NORMAL.height }}
          >
            <FetchError
              message="対戦相手のデッキ分析を取得できませんでした"
              onRetry={() => setReloadKey((key) => key + 1)}
              isRetrying={isLoading}
              compact
            />
          </div>
        ) : (
          <OpponentDeckDistributionChart
            decks={holdSkeleton ? [] : decks}
            isLoading={isLoading || holdSkeleton}
            hasData={!holdSkeleton && stat !== null}
            emptyMessage={
              "この期間の対戦記録がまだありません。\n記録を作成すると対戦相手のデッキ分析が表示されます。"
            }
            replayEntryAnimation={inModal}
          />
        )}
      </div>
    </div>
  );
}

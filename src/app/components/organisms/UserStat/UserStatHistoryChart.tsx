"use client";

import { useEffect, useRef, useState } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip as ChartTooltip,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";
import type { ScriptableContext } from "chart.js";

import FetchError from "@app/components/molecules/FetchError";
import { Card, CardBody } from "@heroui/react";

import { UserStatHistoryType, UserStatMonthlyType } from "@app/types/user_stat_history";
import { ChampionshipSeriesType } from "@app/types/championship_series";
import { seasonOptionsFromChampionshipSeries, currentSeasonValue } from "@app/utils/season";
import TabbedDeckPicker from "@app/components/molecules/TabbedDeckPicker";
import { useSelectableDecks } from "@app/hooks/useSelectableDecks";
import RegulationSegmentedControl from "@app/components/molecules/RegulationSegmentedControl";
import ExcludeDefaultMatchesToggle from "@app/components/molecules/ExcludeDefaultMatchesToggle";
import { useExcludeDefaultMatches } from "@app/hooks/useExcludeDefaultMatches";
import { excludeDefaultMatchesParam } from "@app/utils/excludeDefaultMatches";
import { DEFAULT_REGULATION_ID, regulationDisplay } from "@app/types/regulation";
import { getDeckSpriteBySlot } from "@app/utils/deckSprite";
import { brandChartGradient } from "@app/utils/chartBrandGradient";
import {
  formatLongYearMonth,
  formatShortYearMonth,
  spansMultipleYears,
} from "@app/utils/yearMonthLabel";
import PanelShareModal from "@app/components/organisms/Share/PanelShareModal";
import PanelShareButton from "@app/components/organisms/Share/PanelShareButton";
import UserStatHistoryShareCard from "@app/components/organisms/UserStat/UserStatHistoryShareCard";
import { buildUserStatHistoryPostText } from "@app/utils/panelPostText";
import { useStatsRevision } from "@app/utils/statsClient";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ChartTooltip,
  Filler,
);

type PeriodMode = "3months" | "6months" | "current_season" | "select_season";

// 期間セレクタの表示名。シェア画像・ポスト文の見出しにも使う
const PERIOD_LABELS: Record<PeriodMode, string> = {
  "3months": "直近3ヶ月",
  "6months": "直近6ヶ月",
  current_season: "今シーズン",
  select_season: "シーズン選択",
};

type Props = {
  // セクション見出し。パネル自身が見出し行を描画し、その右端にシェアボタンを置く。
  sectionTitle: string;
  userId: string;
  championshipSeries: ChampionshipSeriesType[];
  /*
   * 不戦勝・不戦敗を外すかの、サーバが cookie から読んだ値(utils/excludeDefaultMatches)。
   * このパネル自体は遅延マウントでサーバ描画されないが、設定を共有する他のパネルと
   * 初回の見た目を揃えるために受け取る。
   */
  initialExcludeDefaultMatches?: boolean;
};

export default function UserStatHistoryChart({
  sectionTitle,
  userId,
  championshipSeries,
  initialExcludeDefaultMatches,
}: Props) {
  // 今シーズンの season 識別子。「シーズン選択」の初期値と、「今シーズン」表示の見出しに使う。
  const currentSeason = currentSeasonValue(championshipSeries);

  const [periodMode, setPeriodMode] = useState<PeriodMode>("3months");
  const [seasonYear, setSeasonYear] = useState<string>(currentSeason);
  const [deckId, setDeckId] = useState<string>("");

  // レギュレーション区分(スタンダード/エクストラ/殿堂/その他)。既定はスタンダード。
  const [regulationId, setRegulationId] = useState<number>(DEFAULT_REGULATION_ID);
  // 不戦勝・不戦敗を集計から外すか(トレーナー情報・戦績分析パネルと共有の設定)
  const [excludeDefaultMatches, toggleExcludeDefaultMatches] = useExcludeDefaultMatches(
    initialExcludeDefaultMatches,
  );
  const [history, setHistory] = useState<UserStatHistoryType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // 取得に失敗したか。失敗時は履歴を捨ててエラー表示に切り替える
  // (前の期間の推移が新しい期間の見出しのまま残ると、別の期間の推移として読めてしまう)
  const [isError, setIsError] = useState(false);
  // 「再読み込み」で取り直すためのキー。増やすと取得のeffectが走り直す
  const [reloadKey, setReloadKey] = useState(0);
  // 集計に入る記録が変わったら取り直す(この画面の上に開いた記録情報モーダルでの変更。utils/statsClient)
  const statsRevision = useStatsRevision();
  // シェアモーダルの開閉
  const [shareOpen, setShareOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ChartJS<"line">>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipTitleRef = useRef<HTMLParagraphElement>(null);
  const tooltipRateRef = useRef<HTMLParagraphElement>(null);
  const tooltipInfoRef = useRef<HTMLParagraphElement>(null);

  const seasonOptions = seasonOptionsFromChampionshipSeries(championshipSeries);

  useEffect(() => {
    let cancelled = false;

    async function fetchHistory() {
      setIsLoading(true);
      try {
        const params = new URLSearchParams();
        if (periodMode === "3months" || periodMode === "6months") {
          params.set("period", periodMode);
        } else if (periodMode === "current_season") {
          params.set("period", "season");
        } else {
          params.set("period", "season");
          params.set("season", seasonYear);
        }
        if (deckId) params.set("deck_id", deckId);
        params.set("regulation_id", String(regulationId));
        params.set(
          "exclude_default_matches",
          excludeDefaultMatchesParam(excludeDefaultMatches),
        );

        const res = await fetch(
          `/api/users/${userId}/stat/history?${params.toString()}`,
          {
            cache: "no-store",
          },
        );
        if (!res.ok) {
          if (!cancelled) {
            setHistory(null);
            setIsError(true);
          }
          return;
        }

        const data: UserStatHistoryType = await res.json();
        if (!cancelled) {
          setHistory(data);
          setIsError(false);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          setHistory(null);
          setIsError(true);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [
    userId,
    periodMode,
    seasonYear,
    deckId,
    regulationId,
    excludeDefaultMatches,
    reloadKey,
    statsRevision,
  ]);

  /*
   * デッキセレクタの候補は、本人のデッキすべて(利用中・アーカイブ済み。記録の無いデッキも含む)を
   * 利用中/アーカイブ済みのタブで分けて出す(記録一覧の絞り込みと同じ。hooks/useSelectableDecks)。
   * 期間には左右されないので、期間を変えても選んでいるデッキはそのまま。その期間に対戦が無ければ
   * グラフは空になる。アーカイブ済みのデッキも選べる(もう使っていないデッキの当時の勝率推移を見る
   * ことに意味があり、集計側も decks.archived_at を条件に含めていない)。
   */
  const {
    decks: ownDecks,
    isLoading: isOwnDecksLoading,
    isError: isOwnDecksError,
    retry: retryOwnDecks,
  } = useSelectableDecks(true);

  // デッキを絞り込んでいるときは、どのデッキを選んでいるかスプライトでも示す(シェア画像)。
  // 1体でも登録があれば position でスロットを固定して2枠表示し、1体も無いデッキでは
  // 何も出さない(モンスターボール2つはデッキの手掛かりにならないため)。
  // スプライトはいまのデッキのもの(デッキ一覧と同じ)。期間で入れ替わらない
  const selectedDeck = deckId ? ownDecks.find((deck) => deck.id === deckId) : undefined;
  const deckSprite1 = getDeckSpriteBySlot(selectedDeck?.sprites ?? [], 1);
  const deckSprite2 = getDeckSpriteBySlot(selectedDeck?.sprites ?? [], 2);
  const hasDeckSprite = Boolean(deckSprite1 || deckSprite2);

  // 描画中の月次推移。ツールチップの計算は描画ごとに作り直す関数から参照する
  const chartData: UserStatMonthlyType[] = history?.history ?? [];

  const hasMultipleYears = spansMultipleYears(chartData.map((d) => d.year_month));

  // clientX からツールチップを表示する（X 軸ラベル上のタップにも対応）
  function showTooltip(clientX: number) {
    const chart = chartRef.current;
    const el = tooltipRef.current;
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!chart || !el || !containerRect) return;

    const canvasRect = chart.canvas.getBoundingClientRect();
    const xOnCanvas = clientX - canvasRect.left;
    const xScale = chart.scales.x;
    if (!xScale) return;

    const rawIdx = xScale.getValueForPixel(xOnCanvas);
    if (rawIdx == null) return;

    const idx = Math.max(0, Math.min(chartData.length - 1, Math.round(rawIdx)));
    const d = chartData[idx];
    if (!d) return;

    if (tooltipTitleRef.current)
      tooltipTitleRef.current.textContent = formatLongYearMonth(d.year_month);
    if (tooltipRateRef.current)
      tooltipRateRef.current.textContent = `${(d.win_rate * 100).toFixed(1)}%`;
    if (tooltipInfoRef.current)
      tooltipInfoRef.current.textContent = `${d.total_matches}戦 ${d.wins}勝 ${d.losses}敗`;

    const pointX = xScale.getPixelForValue(idx);
    const pointY = chart.scales.y.getPixelForValue(d.win_rate * 100);

    el.style.visibility = "hidden";
    el.style.display = "block";
    const tooltipWidth = el.offsetWidth;
    const containerWidth = containerRect.width;

    const rawX = canvasRect.left - containerRect.left + pointX;
    const clampedX = Math.max(
      tooltipWidth / 2,
      Math.min(containerWidth - tooltipWidth / 2, rawX),
    );

    el.style.left = `${clampedX}px`;
    el.style.top = `${canvasRect.top - containerRect.top + pointY}px`;
    el.style.visibility = "visible";
  }

  function hideTooltip() {
    if (tooltipRef.current) tooltipRef.current.style.display = "none";
  }

  const labels = chartData.map((d) => formatShortYearMonth(d.year_month, hasMultipleYears));
  const winRates = chartData.map((d) => Math.round(d.win_rate * 1000) / 10);

  const data = {
    labels,
    datasets: [
      {
        data: winRates,
        // 線・点・線の下の塗りを、ブランドのグラデーション(青 → 藍 → 紫)で左から右へ塗る。
        // 塗りは線と同じ流れの淡い版にする
        borderColor: (c: ScriptableContext<"line">) => brandChartGradient(c.chart),
        backgroundColor: (c: ScriptableContext<"line">) => brandChartGradient(c.chart, 0.1),
        borderWidth: 2,
        pointBackgroundColor: (c: ScriptableContext<"line">) => brandChartGradient(c.chart),
        pointRadius: 4,
        pointHoverRadius: 6,
        pointHitRadius: 24,
        fill: true,
        tension: 0.3,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 0 } as const,
    interaction: {
      mode: "nearest" as const,
      axis: "x" as const,
      intersect: false,
    },
    plugins: {
      legend: { display: false },
      tooltip: { enabled: false },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { color: "#71717a", font: { size: 10 } },
        border: { display: false },
      },
      y: {
        min: 0,
        max: 100,
        ticks: {
          color: "#71717a",
          font: { size: 10 },
          callback: (v: number | string) => `${v}%`,
          stepSize: 25,
        },
        grid: { color: "#e4e4e7" },
        border: { display: false, dash: [3, 3] },
      },
    },
  };

  // シェア画像・ポスト文の見出し。シーズンは「今シーズン」ではなくシーズン名で書く
  // (画像は後から見返されるので、いつのシーズンか分かる方がよい)。
  const periodLabel =
    periodMode === "current_season" || periodMode === "select_season"
      ? (seasonOptions.find(
          (o) => o.value === (periodMode === "current_season" ? currentSeason : seasonYear),
        )?.label ?? PERIOD_LABELS[periodMode])
      : PERIOD_LABELS[periodMode];
  // レギュレーションはパネル上のセグメントで選ぶが、シェア画像には写らない。
  // 既定のスタンダード以外を見ているときは、何のレギュレーションの数字か分かるよう添える。
  const filterLabel =
    regulationId === DEFAULT_REGULATION_ID
      ? periodLabel
      : `${periodLabel}(${regulationDisplay(regulationId).name})`;
  // ポスト文の見出し。どのデッキ使用時の推移かを独立した行で添える
  // (対戦相手のデッキ分析と同じ書き方)。画像の見出しはデッキ名とスプライトで別に組む
  const deckLine = selectedDeck ? `『${selectedDeck.name}』使用時の` : "すべての使用デッキでの";
  const postHeading = `${filterLabel}\n${deckLine}月毎の勝率推移`;

  return (
    <>
      {/* セクション見出し行。タイトルを左、シェアボタンを右端に置く（他の分析パネルと
          同じ配置ルール）。推移が無い・取れていない間は画像に載せる中身が無いため押させない。 */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-default-700">{sectionTitle}</h2>
        <PanelShareButton
          isDisabled={isLoading || isError || chartData.length === 0}
          onPress={() => setShareOpen(true)}
        />
      </div>
      {/* 広い画面ではデッキの候補をパネルの下へ重ねて出すので、切り抜かない(TabbedDeckPicker) */}
      <Card className="lg:overflow-visible">
        <CardBody className="gap-3 p-4 lg:overflow-visible">
          {/* レギュレーション区分の絞り込み */}
          <RegulationSegmentedControl
            regulationId={regulationId}
            onChange={setRegulationId}
          />

          {/* ヘッダー */}
          {/* 期間セレクタ。「シーズン選択」のときだけ左にシーズンセレクタが並ぶ。
              シーズン名は「チャンピオンシップシリーズ2027」と長く、素の幅で2つ並べると
              狭い端末(360px幅)でカードからはみ出して期間セレクタが切れてしまう。
              シーズン側を可変(flex-1 min-w-0)にして余りを吸わせ、行を横いっぱいに使う。
              期間セレクタは選択肢で文字数が変わらないので固定幅(shrink-0)のままにする。 */}
          <div className="flex items-center justify-end gap-2">
            {periodMode === "select_season" && (
              <div className="relative flex-1 min-w-0">
                <select
                  name="user-stat-history-season"
                  value={seasonYear}
                  onChange={(e) => setSeasonYear(e.target.value)}
                  className="w-full appearance-none truncate rounded-lg border border-default-200 bg-default-100 pl-3 pr-7 py-1.5 text-xs font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
                >
                  {seasonOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-default-400 text-[0.625rem]">
                  ▼
                </span>
              </div>
            )}
            <div className="relative shrink-0">
              <select
                name="user-stat-history-period"
                value={periodMode}
                onChange={(e) => setPeriodMode(e.target.value as PeriodMode)}
                className="appearance-none rounded-lg border border-default-200 bg-default-100 pl-3 pr-7 py-1.5 text-xs font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="3months">直近3ヶ月</option>
                <option value="6months">直近6ヶ月</option>
                <option value="current_season">今シーズン</option>
                <option value="select_season">シーズン選択</option>
              </select>
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-default-400 text-[0.625rem]">
                ▼
              </span>
            </div>
          </div>

          {/* デッキセレクタ(対戦相手のデッキ分析パネルと同じ。「使用したすべてのデッキで集計」が既定)。
              利用中/アーカイブ済みのタブで分けた候補から選び、候補と欄にスプライトを出す */}
          <TabbedDeckPicker
            value={deckId}
            onChange={setDeckId}
            decks={ownDecks}
            isLoading={isOwnDecksLoading}
            isError={isOwnDecksError}
            onRetry={retryOwnDecks}
            allLabel="使用したすべてのデッキで集計"
          />

          {/* グラフ */}
          {isError ? (
            <div className="h-40 flex items-center justify-center">
              <FetchError
                message="勝率の推移を取得できませんでした"
                onRetry={() => setReloadKey((key) => key + 1)}
                isRetrying={isLoading}
                compact
              />
            </div>
          ) : isLoading ? (
            <div className="h-40 flex items-center justify-center">
              <span className="text-xs text-default-400">読み込み中...</span>
            </div>
          ) : chartData.length === 0 ? (
            <div className="h-40 flex items-center justify-center">
              <span className="text-xs text-default-400">データがありません</span>
            </div>
          ) : (
            <div
              ref={containerRef}
              className="h-40 relative"
              onTouchStart={(e) => showTooltip(e.touches[0].clientX)}
              onTouchMove={(e) => {
                if (e.touches[0]) showTooltip(e.touches[0].clientX);
              }}
              onTouchEnd={hideTooltip}
              onMouseMove={(e) => showTooltip(e.clientX)}
              onMouseLeave={hideTooltip}
            >
              <Line ref={chartRef} data={data} options={options} />

              {/* カスタムツールチップ（DOM 直接操作） */}
              <div
                ref={tooltipRef}
                className="absolute z-40 pointer-events-none bg-content1 border border-default-200 rounded-xl p-3 shadow-lg text-xs whitespace-nowrap"
                style={{ display: "none", transform: "translate(-50%, calc(-100% - 8px))" }}
              >
                <p ref={tooltipTitleRef} className="font-bold text-default-700 mb-1.5" />
                <p ref={tooltipRateRef} className="text-primary font-bold text-sm" />
                <p ref={tooltipInfoRef} className="text-default-500 mt-0.5" />
              </div>
            </div>
          )}

          {/* 不戦勝・不戦敗の扱い。グラフの下に置く(効く先はこのグラフの勝率)。
              余白は CardBody の gap-3 に任せる */}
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
        description="月毎の勝率推移を画像にして、ポスト文と一緒にシェアできます。"
        postText={buildUserStatHistoryPostText(postHeading, chartData)}
        filenamePrefix="user_stat_history"
      >
        {(captureWidth) => (
          <UserStatHistoryShareCard
            periodLabel={filterLabel}
            deck={
              selectedDeck
                ? {
                    name: selectedDeck.name,
                    spriteIds: [deckSprite1?.id, deckSprite2?.id],
                    hasSprite: hasDeckSprite,
                  }
                : null
            }
            months={chartData}
            excludeDefaultMatches={excludeDefaultMatches}
            width={captureWidth}
          />
        )}
      </PanelShareModal>
    </>
  );
}

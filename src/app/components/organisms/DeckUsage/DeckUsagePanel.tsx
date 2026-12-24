"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";

import {
  ArcElement,
  Chart as ChartJS,
  Tooltip as ChartTooltip,
  type ActiveElement,
  type UpdateMode,
} from "chart.js";
import { Pie } from "react-chartjs-2";
import { AnimatePresence, motion } from "framer-motion";
import { Card, CardBody, Chip, Tab, Tabs } from "@heroui/react";

import PanelShareModal from "@app/components/organisms/Share/PanelShareModal";
import PanelShareButton from "@app/components/organisms/Share/PanelShareButton";
import DeckDistributionShareCard, {
  type ShareDeckRow,
} from "@app/components/organisms/DeckUsage/DeckDistributionShareCard";
import { buildDeckDistributionPostText } from "@app/utils/panelPostText";

import { EnvironmentType } from "@app/types/environment";
import { StandardRegulationType } from "@app/types/standard_regulation";
import { DEFAULT_REGULATION_ID, regulationDisplay } from "@app/types/regulation";
import RegulationSegmentedControl from "@app/components/molecules/RegulationSegmentedControl";
import DeckSprites from "@app/components/molecules/DeckSprites";
import { ChampionshipSeriesType } from "@app/types/championship_series";
import { getDeckSpriteBySlot } from "@app/utils/deckSprite";
import {
  DeckUsageItemType,
  DeckUsageStatType,
  deckUsageRowKey,
} from "@app/types/deck_usage_stat";
import { EXCLUDE_DEFAULT_MATCHES_QUERY } from "@app/utils/excludeDefaultMatches";
import {
  seasonOptionsFromChampionshipSeries,
  currentSeasonValue,
} from "@app/utils/season";
import { lighten } from "@app/utils/color";
import {
  getCurrentYearMonth,
  generateYearMonthOptions,
} from "@app/utils/yearMonthOptions";
import { roundToSignificantDigits } from "@app/utils/number";
import { groupIntoOther } from "@app/utils/deckUsageOther";
import { useStatsRevision } from "@app/utils/statsClient";
import {
  createPieSlicesSpritePlugin,
  createPieCenterSpritePlugin,
  getSpriteBadgeIndexAt,
  type PieSpriteDatasetProps,
} from "@app/utils/pieSlicesSpritePlugin";
import {
  CHART_BOX_DETAIL,
  CHART_BOX_NORMAL,
  paddingByChartHeight,
} from "@app/components/organisms/DeckUsage/pieChartLayout";
import usePieChartFlip from "@app/hooks/usePieChartFlip";
import DeckUsageEmptyState from "@app/components/organisms/DeckUsage/DeckUsageEmptyState";
import FetchError from "@app/components/molecules/FetchError";
import useOldestRecordEventDate from "@app/hooks/useOldestRecordEventDate";

ChartJS.register(ArcElement, ChartTooltip);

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
};

// 円グラフの各スライスに割り当てる配色
const SLICE_COLORS = [
  "#006FEE",
  "#17C964",
  "#F5A524",
  "#F31260",
  "#7828C8",
  "#06B6D4",
  "#9353D3",
  "#FF7B00",
  "#0EA5E9",
  "#D946EF",
];
const OTHER_COLOR = "#A1A1AA";
// 対面率がこの値未満のデッキは「その他」にまとめる
const OTHER_THRESHOLD = 0.05;
// 個別に表示するデッキの最大数（これを超える分は「その他」1件にまとめ、
// 合計の最大表示件数は7件になる）
const MAX_INDIVIDUAL_DECKS = 6;

// 円グラフ本体はスプライト画像を主役にしたいため、塗りは薄いパステル調にする
const SLICE_COLORS_SOFT = SLICE_COLORS.map((c) => lighten(c, 0.55));
const OTHER_COLOR_SOFT = lighten(OTHER_COLOR, 0.55);

const SPRITE_BASE_URL = "https://xx8nnpgt.user.webaccel.jp/images/pokemon-sprites";

function spriteUrl(id: string): string {
  return `${SPRITE_BASE_URL}/${id.replace(/^0+(?!$)/, "")}.png`;
}

// 円グラフのバッジ/中心に渡すスプライトURL。DOM の DeckSprites と表示を揃えるため、
// 実スプライトが1体でも常に2枠分返し、足りない枠は unknown で補完する。
// ただしスプライトが0体(「その他」等)のときは空配列を返してバッジを描画させない。
function deckSpriteUrls(sprites: { id: string }[] | undefined): string[] {
  // position でスロットを固定し、DOM の DeckSprites と枠の並びを揃える。
  // 実スプライトが片方だけでも常に2枠分返し、無い枠は unknown で補完する。
  const s1 = getDeckSpriteBySlot(sprites, 1);
  const s2 = getDeckSpriteBySlot(sprites, 2);
  if (!s1 && !s2) return [];
  const unknown = `${SPRITE_BASE_URL}/unknown.png`;
  return [s1 ? spriteUrl(s1.id) : unknown, s2 ? spriteUrl(s2.id) : unknown];
}

// 勝率に応じた色分け（OpponentDeckUsagePanelの勝率表示と同じ閾値に合わせる）
function winRateChipColor(rate: number): "success" | "default" | "warning" | "danger" {
  if (rate >= 0.55) return "success";
  if (rate >= 0.45) return "default";
  if (rate >= 0.4) return "warning";
  return "danger";
}

function winRateTextColor(rate: number): string {
  if (rate >= 0.55) return "text-success";
  if (rate >= 0.45) return "text-default-500";
  if (rate >= 0.4) return "text-warning";
  return "text-danger";
}

type TooltipState = {
  deck: DeckUsageItemType;
  color: string;
};

type LegendRowProps = {
  deck: DeckUsageItemType;
  idx: number;
  color: string;
  isSelected: boolean;
  onSelect: (idx: number) => void;
};

// 凡例の1行。選択を切り替えたときに描き直すのを、選択が変わった行だけにするためメモ化する
// (タップのたびに全行のスプライト画像・チップを描き直していた)
const DeckUsageLegendRow = memo(function DeckUsageLegendRow({
  deck,
  idx,
  color,
  isSelected,
  onSelect,
}: LegendRowProps) {
  return (
    <div
      onClick={() => onSelect(idx)}
      className={`flex items-center gap-2 rounded-xl px-3 py-1.5 cursor-pointer transition-colors duration-150 ${
        isSelected
          ? "bg-default-200 ring-1 ring-default-400"
          : "bg-default-100 hover:bg-default-200"
      }`}
    >
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      <div className="w-16 flex justify-center shrink-0">
        <DeckSprites sprites={deck.pokemon_sprites} size={32} />
      </div>
      <span className="font-bold text-xs text-default-700 truncate flex-1 min-w-0">
        {deck.name}
      </span>
      {/* 区切り線は引かない
          (OpponentDeckDistributionChart の凡例と同じ理由)。 */}
      <div className="flex flex-col items-end gap-1 shrink-0 whitespace-nowrap pl-3">
        <span className="font-black text-xs text-default-700 tabular-nums">
          {(deck.usage_rate * 100).toFixed(1)}%({deck.count}件)
        </span>
        <Chip
          size="sm"
          variant="flat"
          color={winRateChipColor(deck.win_rate)}
          classNames={{
            base: "h-4 px-0.5",
            content: "text-[0.5625rem] font-black tabular-nums px-1",
          }}
        >
          勝率 {(deck.win_rate * 100).toFixed(1)}%
        </Chip>
      </div>
    </div>
  );
});


export default function DeckUsagePanel({
  userId,
  environments,
  currentEnvironmentId,
  standardRegulations,
  championshipSeries,
  userCreatedAt,
  sectionTitle,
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
  const [stat, setStat] = useState<DeckUsageStatType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // 取得に失敗したか。失敗時は集計を捨ててエラー表示に切り替える
  // (前の期間の数字が新しい期間ラベルのまま残ると、別の期間の集計として読めてしまう)
  const [isError, setIsError] = useState(false);
  // 「再読み込み」で取り直すためのキー。増やすと取得のeffectが走り直す
  const [reloadKey, setReloadKey] = useState(0);
  // 集計に入る記録が変わったら取り直す(この画面の上に開いた記録情報モーダルでの変更。utils/statsClient)
  const statsRevision = useStatsRevision();
  // 選択中のデッキ(凡例・スライスの位置)。詳細カードの中身はここから求める
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  // 円グラフのデータを差し替えるときの更新モード(react-chartjs-2 の updateMode)。
  // 選択の切り替えでは "none"(アニメ無し)、集計の切り替えでは既定のアニメにする。
  //
  // 選択の切り替えに chart.js 既定の更新アニメ(1000ms)を使うと、値の変わらない角度・半径まで
  // アニメ対象になり、1秒間毎フレーム円グラフを描き直す。色が変わる様子も、以前は開閉中に
  // 毎フレーム走っていた即時更新で直後のフレームに確定していて、実際には見えていなかった。
  const [chartUpdateMode, setChartUpdateMode] = useState<UpdateMode | undefined>(undefined);
  // シェアモーダルの開閉
  const [shareOpen, setShareOpen] = useState(false);

  const chartRef = useRef<ChartJS<"pie">>(null);
  // 円グラフの入れ物(開閉後の寸法をすぐに持つ)と、開閉の動きの transform をかける要素
  const chartBoxRef = useRef<HTMLDivElement>(null);
  const chartFlipRef = useRef<HTMLDivElement>(null);

  // 「月次」の選択肢は、実際に記録されている最も古い対戦のevent_dateを起点にする。
  // 取得前・取得失敗時はユーザー登録日、それも無ければ直近12ヶ月にフォールバックする
  // (対戦相手のデッキ分析パネルと同じ扱い。どちらも同じ値を使うので取得は共有される)。
  const oldestEventDate = useOldestRecordEventDate(userId);
  // 下の絞り込み部分をメモ化するので、選択肢も描画のたびに作り直さない
  const yearMonthOptions = useMemo(
    () => generateYearMonthOptions(oldestEventDate ?? userCreatedAt ?? undefined),
    [oldestEventDate, userCreatedAt],
  );
  const seasonOptions = useMemo(
    () => seasonOptionsFromChampionshipSeries(championshipSeries),
    [championshipSeries],
  );

  useEffect(() => {
    let cancelled = false;

    async function fetchStat() {
      setIsLoading(true);
      try {
        // 勝率・対戦数は不戦勝・不戦敗を外して集計する(utils/excludeDefaultMatches)
        const params = new URLSearchParams(EXCLUDE_DEFAULT_MATCHES_QUERY);
        params.set("regulation_id", String(regulationId));
        // 同じデッキでも、相棒(スプライト)を入れ替えた前後は別の行として出す
        params.set("split_by_sprites", "true");
        if (filterMode === "month" && yearMonth) {
          params.set("year_month", yearMonth);
        } else if (filterMode === "environment" && environmentId) {
          params.set("environment_id", environmentId);
        } else if (filterMode === "season" && season) {
          params.set("season", season);
        } else if (filterMode === "regulation" && standardRegulationId) {
          params.set("standard_regulation_id", standardRegulationId);
        }

        const res = await fetch(`/api/users/${userId}/deck-usage?${params.toString()}`, {
          cache: "no-store",
        });

        if (!res.ok) {
          if (!cancelled) {
            setStat(null);
            setIsError(true);
          }
          return;
        }

        const data: DeckUsageStatType = await res.json();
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
  }, [
    userId,
    filterMode,
    yearMonth,
    environmentId,
    season,
    standardRegulationId,
    regulationId,
    reloadKey,
    statsRevision,
  ]);

  const decks = useMemo(() => stat?.decks ?? [], [stat]);

  // 不戦勝・不戦敗として外した対戦数の合計。0 なら但し書きを出さない
  // (実際に外していないのに断りだけ出ると、何を除いたのか分からなくなる)。
  const defaultMatchCount = useMemo(
    () => decks.reduce((sum, deck) => sum + (deck.default_match_count ?? 0), 0),
    [decks],
  );

  // 表示件数が多いとノイズになるため、対面率が低いデッキは「その他」にまとめる
  const { displayItems: displayDecks, hasOther } = useMemo(
    () =>
      groupIntoOther(decks, {
        threshold: OTHER_THRESHOLD,
        maxIndividual: MAX_INDIVIDUAL_DECKS,
        // 使用率(件数)が並んだデッキは、勝率の高い方を上に並べる
        tieBreak: (a, b) => b.win_rate - a.win_rate,
        createOther: (aggregate, rest): DeckUsageItemType => {
          const gameCount = rest.reduce((sum, item) => sum + item.game_count, 0);
          const goFirstCount = rest.reduce((sum, item) => sum + item.go_first_count, 0);
          const goSecondCount = gameCount - goFirstCount;
          const goFirstWins = rest.reduce((sum, item) => sum + item.go_first_wins, 0);
          const goSecondWins = rest.reduce((sum, item) => sum + item.go_second_wins, 0);

          return {
            deck_id: "",
            name: "その他",
            pokemon_sprites: [],
            game_count: gameCount,
            go_first_count: goFirstCount,
            go_second_count: goSecondCount,
            go_first_rate: gameCount > 0 ? goFirstCount / gameCount : 0,
            go_first_wins: goFirstWins,
            go_first_win_rate: goFirstCount > 0 ? goFirstWins / goFirstCount : 0,
            go_second_wins: goSecondWins,
            go_second_win_rate: goSecondCount > 0 ? goSecondWins / goSecondCount : 0,
            ...aggregate,
          };
        },
      }),
    [decks],
  );

  // スライスごとの色（凡例とグラフで一致させる）
  const deckColors = useMemo(
    () =>
      displayDecks.map((_, idx) =>
        hasOther && idx === displayDecks.length - 1 ? OTHER_COLOR : SLICE_COLORS[idx],
      ),
    [displayDecks, hasOther],
  );
  // 円グラフ本体に使う薄色（凡例・ツールチップの文字色は従来通り濃色を使う）
  const deckColorsSoft = useMemo(
    () =>
      displayDecks.map((_, idx) =>
        hasOther && idx === displayDecks.length - 1
          ? OTHER_COLOR_SOFT
          : SLICE_COLORS_SOFT[idx],
      ),
    [displayDecks, hasOther],
  );

  // シェア画像・ポスト文に渡す表示データ。
  // 画面の円グラフ・凡例と同じ並び(「その他」に集約したあと)にする。
  const shareRows = useMemo(
    () =>
      displayDecks.map((deck, idx): ShareDeckRow => {
        const sprite1 = getDeckSpriteBySlot(deck.pokemon_sprites, 1);
        const sprite2 = getDeckSpriteBySlot(deck.pokemon_sprites, 2);
        return {
          key: deckUsageRowKey(deck) || `other-${idx}`,
          name: deck.name,
          spriteIds: [sprite1?.id, sprite2?.id],
          hasSprite: Boolean(sprite1 || sprite2),
          count: deck.count,
          usageRate: deck.usage_rate,
          winRate: deck.win_rate,
        };
      }),
    [displayDecks],
  );

  // react-chartjs-2はマウント後にplugins prop自体の変更を反映しない
  // (useMemoで作り直しても、react-chartjs-2側が古いプラグインインスタンスを使い続けてしまう)ため、
  // プラグインは固定にし、描く内容はデータセットの独自プロパティ(下の chartData)で渡す。
  // データは描画のたびに同期されるので、プラグインは常に最新の state を見る。
  //
  // 外周に色バッジ付きで表示するスプライト画像（実際に登録されている分のみ。最大2体）
  // 「その他」など情報を持たないデッキは何も描画しない
  // 詳細カード表示中は選択デッキの情報を円の中心にまとめて表示するため、外周のバッジは消す
  const spritePlugin = useMemo(() => createPieSlicesSpritePlugin(), []);

  // 詳細カード表示中、選択中のデッキのスプライトと使用率を円の中心に表示する
  const centerSpritePlugin = useMemo(() => createPieCenterSpritePlugin(), []);

  // 詳細カードに出すデッキ
  const tooltip = useMemo<TooltipState | null>(
    () =>
      selectedIdx != null && displayDecks[selectedIdx]
        ? { deck: displayDecks[selectedIdx], color: deckColors[selectedIdx] }
        : null,
    [selectedIdx, displayDecks, deckColors],
  );

  // データが切り替わったら選択状態をリセット。
  // effect で戻すと前のデータに前の選択が乗った描画が一度挟まるので、前回のデータを控えて描画中に戻す
  const [prevStat, setPrevStat] = useState(stat);
  if (prevStat !== stat) {
    setPrevStat(stat);
    setSelectedIdx(null);
    setChartUpdateMode(undefined);
  }

  // 詳細表示を閉じて円グラフのみの表示に戻す
  const closeDetail = useCallback(() => {
    setSelectedIdx(null);
    setChartUpdateMode("none");
  }, []);

  // 凡例・スライスのタップ。同じ項目を再タップしたら詳細表示を消す。
  // 凡例の行(メモ化)に渡すので、選択状態に依存しない形で作る
  const selectDeck = useCallback((idx: number) => {
    setSelectedIdx((prev) => (prev === idx ? null : idx));
    setChartUpdateMode("none");
  }, []);

  // 円グラフのコンテナ（スライス部分＋外側の余白）のクリックを自前でヒットテストする。
  // chart.jsのoptions.onClickは「chartArea」の外側（＝スプライトバッジを描く余白部分）を
  // タップした場合一切呼ばれない仕様のため、その領域のタップも拾うためにコンテナ側でハンドリングする。
  function handleChartAreaClick(e: ReactMouseEvent<HTMLDivElement>) {
    const chart = chartRef.current;
    if (!chart) return;
    const elements = chart.getElementsAtEventForMode(
      e.nativeEvent,
      "nearest",
      { intersect: true },
      false,
    ) as ActiveElement[];
    if (elements.length > 0) {
      selectDeck(elements[0].index);
      return;
    }

    // スライス本体に当たらなかった場合、外周のスプライトバッジをタップしていないか確認する
    const badgeIndex = getSpriteBadgeIndexAt(chart, e.nativeEvent);
    if (badgeIndex !== null) {
      selectDeck(badgeIndex);
      return;
    }

    closeDetail();
  }


  const periodFilterLabel =
    filterMode === "month"
      ? (yearMonthOptions.find((o) => o.value === yearMonth)?.label ?? yearMonth)
      : filterMode === "environment"
        ? `『${environments.find((e) => e.id === environmentId)?.title ?? ""}』環境`
        : filterMode === "season"
          ? (seasonOptions.find((o) => o.value === season)?.label ?? season)
          : `『${standardRegulations.find((r) => r.id === standardRegulationId)?.marks ?? ""}』`;

  // レギュレーションはパネル上のセグメントで選ぶが、シェア画像には写らない。
  // 既定のスタンダード以外を見ているときは、何のレギュレーションの数字か分かるよう添える。
  const filterLabel =
    regulationId === DEFAULT_REGULATION_ID
      ? periodFilterLabel
      : `${periodFilterLabel}(${regulationDisplay(regulationId).name})`;

  // 円グラフのデータ。描画のたびに作り直すと、react-chartjs-2 がパネルの再描画のたびに
  // chart.update() を呼び、既定の更新アニメ(1000ms)で1秒間円グラフを描き直し続ける
  // (シェアボタンを押すなど、円グラフに関係の無い再描画でも)。中身が変わるときだけ作る。
  const chartData = useMemo(() => {
    // プラグインに渡す描画内容(PieSpriteDatasetProps)
    const selectedDeck = selectedIdx != null ? displayDecks[selectedIdx] : undefined;
    const spriteDatasetProps: PieSpriteDatasetProps = {
      spriteUrls: displayDecks.map((deck) => deckSpriteUrls(deck.pokemon_sprites)),
      sliceColors: displayDecks.map((_, idx) => deckColors[idx] ?? OTHER_COLOR),
      percentTexts: displayDecks.map((deck) =>
        deck.usage_rate != null ? `${roundToSignificantDigits(deck.usage_rate * 100, 3)}%` : null,
      ),
      hideSliceBadges: selectedDeck != null,
      centerSpriteUrls: selectedDeck ? deckSpriteUrls(selectedDeck.pokemon_sprites) : null,
      centerPercentText: selectedDeck
        ? `${roundToSignificantDigits(selectedDeck.usage_rate * 100, 3)}%`
        : null,
    };

    return {
      labels: displayDecks.map((d) => d.name),
      datasets: [
        {
          data: displayDecks.map((d) => d.count),
          // 通常時は薄色にして無機質さを抑え、選択中のスライスだけ元の鮮やかな色にして目立たせる。
          // chart.jsのhover/active機構(setActiveElements・hoverBackgroundColor)は、
          // 選択時にグラフの横幅が変わって発生するresize処理の途中でリセットされてしまうため使わず、
          // 通常のデータ(backgroundColor)として選択状態を表現する。
          //
          // 選択中のスライスを外側に押し出す(dataset.offset)強調は使わない。
          // chart.jsのoffsetはスライスを中心角方向へずらすと同時に外半径も広げるため、
          // 詳細カード表示中(円の中心に白いバッジを敷いてドーナツ状に見せている状態)では
          // 選択スライスだけリングの太さが太くなってしまう。
          // 特にデッキが1件だけのときは円全体がずれて、リングの太さが上下で不均等になる。
          backgroundColor: displayDecks.map((_, i) =>
            i === selectedIdx ? deckColors[i] : deckColorsSoft[i],
          ),
          borderColor: "#ffffff",
          // スライス同士の境界を白線で区切る。ただしデッキが1件だけのときは円弧が360°になり、
          // 始点と終点が同じ位置で重なるため、区切る相手がいないのに12時方向へ白線が引かれて
          // 円(詳細表示中はリング)が切れて見えてしまう。1件のときは枠線を引かない。
          borderWidth: displayDecks.length > 1 ? 2 : 0,
          // スプライトバッジ・中心表示の材料(プラグインが描画時に読む)
          ...spriteDatasetProps,
        },
      ],
    };
  }, [displayDecks, deckColors, deckColorsSoft, selectedIdx]);

  // 詳細カード表示中は外周バッジを描画しないため余白は最低限でよく、その分円を大きく表示できる
  // (余白はキャンバスの高さから決まる。paddingByChartHeight)。
  // 開閉の動きは寸法ではなく transform で見せる(usePieChartFlip)。
  usePieChartFlip({
    chartRef,
    boxRef: chartBoxRef,
    flipRef: chartFlipRef,
    isDetail: tooltip != null,
  });
  // 入れ物の高さ(通常表示・詳細表示の定常値)
  const containerHeight = (tooltip ? CHART_BOX_DETAIL : CHART_BOX_NORMAL).height;

  // options オブジェクトは作り直さない。react-chartjs-2 は options prop が変わるたびに
  // chart.options を差し替えて円グラフを更新し直すため。
  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      // 狭いスライスのスプライトを円の外側に描画するための余白
      // （円自体は縮小しない。下記コンテナの高さ側で吸収する）。
      // 詳細カードの開閉中は、キャンバスの高さに合わせて通常表示と詳細表示の間を補間する。
      layout: { padding: paddingByChartHeight },
      // クリック判定は下のコンテナdiv側(handleChartAreaClick)で行うため、ここでは何もしない
      // (chart.jsのoptions.onClickはchartArea外側=余白部分のタップを検知できないため)
      plugins: {
        legend: { display: false },
        // ビルトイン tooltip を無効化してカスタム HTML tooltip を使う
        tooltip: { enabled: false },
      },
    }),
    [],
  );

  /*
   * 見出し行と絞り込み部分は、詳細カードの開閉(選択の切り替え)とは関係が無い。
   * タップのたびに HeroUI の Tabs やセグメント、セレクトまで描き直していたので、
   * 要素ごとメモ化して、関係する値が変わったときだけ作り直す。
   */
  // セクション見出し行。タイトルを左、シェアボタンを右端に置く（ダッシュボードの
  // 「対戦環境データ」の見出し行と同じ配置ルール）。集計が空の間は画像に載せる
  // 中身が無いためシェアを押させない。
  const isShareDisabled = isLoading || decks.length === 0;
  const header = useMemo(
    () => (
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-default-700">{sectionTitle}</h2>
        <PanelShareButton isDisabled={isShareDisabled} onPress={() => setShareOpen(true)} />
      </div>
    ),
    [sectionTitle, isShareDisabled],
  );

  const filterControls = useMemo(() => {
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

    return (
      <>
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
            name="deck-usage-period"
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
        <p className="text-center text-xs text-default-400 -mt-2">
          {filterLabel} のデッキ使用率
        </p>
      </>
    );
  }, [
    regulationId,
    filterMode,
    yearMonth,
    environmentId,
    season,
    standardRegulationId,
    yearMonthOptions,
    seasonOptions,
    environments,
    standardRegulations,
    filterLabel,
  ]);

  // ポスト文の見出し。集計条件の但し書きは入れない(utils/panelPostText)
  const postSubtitle = `${filterLabel} のデッキ使用率`;
  // シェア画像の見出し。断りは画像の中だけに置く
  // (対戦相手のデッキ分析パネルと同じ組み方。画像側は whitespace-pre-line で受ける)。
  const shareSubtitle = `${postSubtitle}\n不戦勝・不戦敗を除く`;

  // シェアモーダル。選択の切り替えとは関係が無いので、上と同じ理由でメモ化する
  const shareModal = useMemo(
    () => (
      <PanelShareModal
        isOpen={shareOpen}
        onOpenChange={() => setShareOpen((open) => !open)}
        onClose={() => setShareOpen(false)}
        description="デッキ使用率分析を画像にして、ポスト文と一緒にシェアできます。"
        postText={buildDeckDistributionPostText(postSubtitle, shareRows)}
        filenamePrefix="deck_usage"
      >
        {(width) => (
          <DeckDistributionShareCard
            title="デッキ使用率分析"
            subtitle={shareSubtitle}
            rows={shareRows}
            colors={deckColors}
            softColors={deckColorsSoft}
            usageLabel="使用率"
            width={width}
          />
        )}
      </PanelShareModal>
    ),
    [shareOpen, postSubtitle, shareRows, shareSubtitle, deckColors, deckColorsSoft],
  );

  return (
    <>
      {header}
      <Card>
        <CardBody className="gap-4 p-4">
          {filterControls}

          {/* グラフ + 凡例 */}
          {isError ? (
            // 読み込み中・空状態・グラフと同じ高さの枠に収める(差し替わりで下がずれないように)
            <div
              className="flex items-center justify-center"
              style={{ height: CHART_BOX_NORMAL.height }}
            >
              <FetchError
                message="デッキ使用率を取得できませんでした"
                onRetry={() => setReloadKey((key) => key + 1)}
                isRetrying={isLoading}
                compact
              />
            </div>
          ) : isLoading && !stat ? (
            <div
              className="flex items-center justify-center"
              style={{ height: CHART_BOX_NORMAL.height }}
            >
              <span className="text-xs text-default-400">読み込み中...</span>
            </div>
          ) : decks.length === 0 ? (
            <DeckUsageEmptyState
              message={
                "この期間の対戦記録がまだありません。\n記録を作成するとデッキ使用率が表示されます。"
              }
            />
          ) : (
            <>
              {/* グラフ領域＋詳細カード。選択時はグラフを左に寄せ、右側に詳細カードを表示する（グラフには重ねない） */}
              <div className="relative flex items-stretch gap-3">
                {/* 場所取り。幅・高さだけを CSS の transition で動かし、詳細カードと下の凡例を
                    滑らかに動かす。円グラフ本体はこの上に重ねる(usePieChartFlip 参照) */}
                <div
                  className={`shrink-0 transition-all duration-300 ${tooltip ? "w-3/5" : "w-full"}`}
                  style={{ height: containerHeight }}
                />
                {/* 円グラフ本体。寸法はアニメさせず開閉後の値(場所取りの w-3/5 と同じ 60%)を
                    すぐに持ち、開閉の動きは中の要素の transform で見せる */}
                <div
                  ref={chartBoxRef}
                  onClick={handleChartAreaClick}
                  className={`absolute left-0 top-0 transition-opacity duration-300 ${isLoading ? "opacity-30" : "opacity-100"}`}
                  style={{ width: tooltip ? "60%" : "100%", height: containerHeight }}
                >
                  <div ref={chartFlipRef} className="h-full w-full">
                    <Pie
                      ref={chartRef}
                      data={chartData}
                      options={chartOptions}
                      plugins={[spritePlugin, centerSpritePlugin]}
                      updateMode={chartUpdateMode}
                    />
                  </div>
                </div>

                {/* タップしたデッキの詳細（再タップで閉じて円グラフのみの表示に戻す。閉じる際は右にフェードアウトする） */}
                <AnimatePresence>
                  {tooltip && (
                    <motion.div
                      key="deck-detail"
                      onClick={closeDetail}
                      initial={{ opacity: 0, x: 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 24 }}
                      transition={{ duration: 0.3, ease: "easeInOut" }}
                      className="flex-1 min-w-0 flex flex-col items-center justify-center gap-1.5 rounded-xl border border-default-200 bg-content1 px-2 py-3 shadow-sm cursor-pointer"
                      style={{ borderLeftColor: tooltip.color, borderLeftWidth: 4 }}
                    >
                      <DeckSprites sprites={tooltip.deck.pokemon_sprites} size={32} />
                      <p className="text-xs font-bold text-default-700 text-center truncate w-full">
                        {tooltip.deck.name}
                      </p>
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="text-[0.625rem] font-bold text-default-400">使用率</span>
                        <span className="text-lg font-black tabular-nums leading-none text-default-700">
                          {(tooltip.deck.usage_rate * 100).toFixed(1)}
                          <span className="text-xs font-bold">%</span>
                        </span>
                        <span className="text-[0.625rem] text-default-400">
                          ({tooltip.deck.count}件)
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-0.5 mt-1.5 pt-3 border-t border-default-200 w-full">
                        <span className="text-[0.625rem] font-bold text-default-400">勝率</span>
                        <span
                          className={`text-base font-black tabular-nums ${winRateTextColor(tooltip.deck.win_rate)}`}
                        >
                          {(tooltip.deck.win_rate * 100).toFixed(1)}%
                        </span>
                        <span className="text-[0.5625rem] text-default-400">
                          {tooltip.deck.wins}勝{tooltip.deck.losses}敗
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 凡例リスト（スプライト画像 + デッキ名 + 使用率） */}
              <div className="flex flex-col gap-1.5">
                {displayDecks.map((deck, idx) => (
                  <DeckUsageLegendRow
                    key={deckUsageRowKey(deck) || `unknown-${idx}`}
                    deck={deck}
                    idx={idx}
                    color={deckColors[idx]}
                    isSelected={selectedIdx === idx}
                    onSelect={selectDeck}
                  />
                ))}
              </div>

              {/* 不戦勝・不戦敗は集計から外している(utils/excludeDefaultMatches)。
                  除外は勝率だけでなく件数・使用率にも効くため、凡例の下にまとめて断る。
                  公式のスイスドロー成績と数字が食い違う理由がここで分かる。 */}
              {defaultMatchCount > 0 && (
                <p className="px-1 text-[0.625rem] text-default-400">
                  不戦勝・不戦敗{defaultMatchCount}件を除いて集計しています
                </p>
              )}
            </>
          )}

        </CardBody>
      </Card>

      {shareModal}
    </>
  );
}

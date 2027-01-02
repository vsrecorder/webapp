"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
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
import { Accordion, AccordionItem, Chip, type Selection } from "@heroui/react";
import { LuChevronDown } from "react-icons/lu";

import { OpponentDeckUsageItemType } from "@app/types/opponent_deck_usage_stat";
import DeckSprites from "@app/components/molecules/DeckSprites";
import { getDeckSpriteBySlot } from "@app/utils/deckSprite";
import { lighten } from "@app/utils/color";
import { roundToSignificantDigits } from "@app/utils/number";
import { groupIntoOther } from "@app/utils/deckUsageOther";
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
import { useAccordionMotion } from "@app/hooks/useAccordionMotion";

ChartJS.register(ArcElement, ChartTooltip);

type Props = {
  decks: OpponentDeckUsageItemType[];
  isLoading: boolean;
  // 一度でもデータ取得が完了しているか（初回読み込み中とロード済みで空件数を区別するため）
  hasData: boolean;
  emptyMessage: string;
  // モーダル内で使う場合のみ true にする。モーダルの開くアニメーション中にチャートが初期化されると、
  // chart.jsの入場アニメ(円を描くスイープ)が「初回描画の横取り」でスキップされてしまう。
  // そのため、開き切って寸法が確定してから reset()+update() でネイティブの入場アニメを1回だけ再生し直す。
  // ページ内(ホーム/デッキ詳細)では標準どおり再生されるので不要。既定 false = 従来と完全に同一挙動。
  replayEntryAnimation?: boolean;
};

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
const OTHER_THRESHOLD = 0.03;
// 個別に表示するデッキの最大数（これを超える分は「その他」1件にまとめ、
// 合計の最大表示件数は7件になる）
const MAX_INDIVIDUAL_DECKS = 6;
// 「その他」がこの割合以上を占めると、どのデッキと当たっているのかが分布から読み取れなく
// なってしまうため、下回るまで個別表示するデッキを増やす
const OTHER_RATE_CAP = 0.5;
// 上の拡張で個別表示できる最大数。スライスと凡例の色は SLICE_COLORS を index で引くため、
// 配色数がそのまま上限になる（個別10件 +「その他」で最大11件）。
// 対面デッキが極端に分散していて10件まで増やしても「その他」が OTHER_RATE_CAP を
// 下回らない場合は、この件数で打ち切る。
const MAX_INDIVIDUAL_DECKS_EXPANDED = SLICE_COLORS.length;

// 「その他」の内訳アコーディオンの選択キー。参照を固定して、開閉していないのに
// 制御プロパティが毎回変わることによる再描画を避ける。
const OTHER_EXPANDED_KEYS = new Set(["other"]);
const OTHER_COLLAPSED_KEYS = new Set<string>();

// 円グラフ本体はスプライト画像を主役にしたいため、塗りは薄いパステル調にする
const SLICE_COLORS_SOFT = SLICE_COLORS.map((c) => lighten(c, 0.55));
const OTHER_COLOR_SOFT = lighten(OTHER_COLOR, 0.55);

const SPRITE_BASE_URL = "https://xx8nnpgt.user.webaccel.jp/images/pokemon-sprites";

function spriteUrl(id: string): string {
  return `${SPRITE_BASE_URL}/${id.replace(/^0+(?!$)/, "")}.png`;
}

// 円グラフのバッジ/中心に渡すスプライトURL。DOM の DeckSprites と表示を揃えるため、
// 実スプライトが1体でも常に2枠分返し、足りない枠は unknown で補完する。
// スプライトが0体のときは空配列を返してバッジを描画させない。
function deckSpriteUrls(sprites: { id: string }[] | undefined): string[] {
  // position でスロットを固定し、DOM の DeckSprites と枠の並びを揃える。
  const s1 = getDeckSpriteBySlot(sprites, 1);
  const s2 = getDeckSpriteBySlot(sprites, 2);
  if (!s1 && !s2) return [];
  const unknown = `${SPRITE_BASE_URL}/unknown.png`;
  return [s1 ? spriteUrl(s1.id) : unknown, s2 ? spriteUrl(s2.id) : unknown];
}

// 勝率に応じた色分け（UserStatPanel/UserProfileCardの勝率表示と同じ閾値に合わせる）
export function winRateChipColor(rate: number): "success" | "default" | "warning" | "danger" {
  if (rate >= 0.55) return "success";
  if (rate >= 0.45) return "default";
  if (rate >= 0.4) return "warning";
  return "danger";
}

export function winRateTextColor(rate: number): string {
  if (rate >= 0.55) return "text-success";
  if (rate >= 0.45) return "text-default-500";
  if (rate >= 0.4) return "text-warning";
  return "text-danger";
}

type TooltipState = {
  deck: OpponentDeckUsageItemType;
  color: string;
};

// 「その他」に集約されたデッキは、内訳（集約前の個々のデッキ）を others に保持する。
// 通常のデッキ項目では未設定。
type DisplayDeckItem = OpponentDeckUsageItemType & {
  others?: OpponentDeckUsageItemType[];
};

/*
 * 対戦相手のデッキ一覧を「その他」に集約し、スライス/凡例の配色まで含めた表示用データを返す。
 *
 * 円グラフ本体だけでなく、シェア画像(DeckDistributionShareCard)も同じ並び・同じ色で
 * 描く必要があるため、集約と配色をここに集約して呼び出し側から使えるようにしている。
 * 別々に計算すると、画面とシェア画像で「その他」の境目や色がずれてしまう。
 */
export function buildOpponentDeckDisplay(decks: OpponentDeckUsageItemType[]): {
  items: DisplayDeckItem[];
  colors: string[];
  softColors: string[];
} {
  const { displayItems, hasOther } = groupIntoOther<DisplayDeckItem>(decks, {
    threshold: OTHER_THRESHOLD,
    maxIndividual: MAX_INDIVIDUAL_DECKS,
    otherRateCap: OTHER_RATE_CAP,
    expandedMaxIndividual: MAX_INDIVIDUAL_DECKS_EXPANDED,
    // 対面率(件数)が並んだデッキは、勝率の高い方を上に並べる
    tieBreak: (a, b) => b.win_rate - a.win_rate,
    createOther: (aggregate, rest): DisplayDeckItem => ({
      deck_info: "その他",
      pokemon_sprites: [],
      ...aggregate,
      others: rest,
    }),
  });

  const isOther = (idx: number) => hasOther && idx === displayItems.length - 1;

  return {
    items: displayItems,
    colors: displayItems.map((_, idx) =>
      isOther(idx) ? OTHER_COLOR : SLICE_COLORS[idx],
    ),
    // 円グラフ本体に使う薄色（凡例・詳細カードの文字色は従来通り濃色を使う）
    softColors: displayItems.map((_, idx) =>
      isOther(idx) ? OTHER_COLOR_SOFT : SLICE_COLORS_SOFT[idx],
    ),
  };
}


// 凡例1行分の中身（スプライト・デッキ名・対面率・勝率）。
// 通常の凡例行と、「その他」を展開した内訳行の両方で使い回す。
//
// indicator は「その他」行だけに渡す展開アイコン。アコーディオン既定の位置（行の右端）に
// 出すと、その幅ぶん数値ブロックだけが内側へ押し込まれ、「その他」行の対面率・勝率が
// 他の行と縦に揃わなくなる。名前と数値の間に挟むことで、右端は全行で揃う。
function OpponentDeckLegendRow({
  deck,
  indicator,
}: {
  deck: OpponentDeckUsageItemType;
  indicator?: ReactNode;
}) {
  return (
    <>
      <div className="w-16 flex justify-center shrink-0">
        <DeckSprites sprites={deck.pokemon_sprites} size={32} />
      </div>
      <span className="flex flex-1 min-w-0 items-center gap-1">
        <span className="font-bold text-xs text-default-700 truncate min-w-0">
          {deck.deck_info}
        </span>
        {indicator}
      </span>
      {/* 区切り線は引かない。数値の桁数で右ブロックの幅が変わるため、線を入れると
          行ごとに縦位置がずれてかえって粗く見える。右端は items-end で揃うので、
          名前との間は余白だけで足りる。 */}
      <div className="flex flex-col items-end gap-1 shrink-0 whitespace-nowrap pl-3">
        <span className="text-[0.625rem] text-default-400 tabular-nums">
          対面率 {(deck.usage_rate * 100).toFixed(1)}% ({deck.count}件)
        </span>
        <Chip
          size="sm"
          variant="flat"
          color={winRateChipColor(deck.win_rate)}
          classNames={{
            base: "h-5 px-0.5",
            content: "text-[0.6875rem] font-black tabular-nums px-1.5",
          }}
        >
          勝率 {(deck.win_rate * 100).toFixed(1)}%
        </Chip>
      </div>
    </>
  );
}

type LegendItemProps = {
  deck: DisplayDeckItem;
  idx: number;
  color: string;
  isSelected: boolean;
  isOtherExpanded: boolean;
  onSelect: (idx: number) => void;
  onOtherExpandedChange: (expanded: boolean) => void;
};

// 凡例の1項目。「その他」に集約された行だけは、集約前の個々のデッキをアコーディオンで展開して一覧できる。
// 選択を切り替えたときに描き直すのを、選択が変わった行だけにするためメモ化する
// (タップのたびに全行のスプライト画像・チップ・アコーディオンを描き直していた)
const OpponentDeckLegendItem = memo(function OpponentDeckLegendItem({
  deck,
  idx,
  color,
  isSelected,
  isOtherExpanded,
  onSelect,
  onOtherExpandedChange,
}: LegendItemProps) {
  const motionProps = useAccordionMotion();

  const others = deck.others;
  if (others && others.length > 0) {
    return (
      <Accordion
        isCompact
        className="px-0"
        selectedKeys={isOtherExpanded ? OTHER_EXPANDED_KEYS : OTHER_COLLAPSED_KEYS}
        onSelectionChange={(keys: Selection) =>
          onOtherExpandedChange(keys === "all" || keys.size > 0)
        }
        itemClasses={{
          base: `rounded-xl px-3 ${
            isSelected
              ? "bg-default-200 ring-1 ring-default-400"
              : "bg-default-100"
          }`,
          trigger: "py-1.5 gap-2",
          title: "min-w-0",
          content: "pt-0 pb-2",
        }}
      >
        <AccordionItem
          key="other"
          aria-label={`${deck.deck_info}の内訳`}
          motionProps={motionProps}
          // 既定のアイコンは行の右端に出て数値ブロックを押し込むため隠し、
          // 代わりにデッキ名の直後へ自前で置く（閉じているとき「>」、開くと下向き）。
          hideIndicator
          title={
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <OpponentDeckLegendRow
                deck={deck}
                indicator={
                  <LuChevronDown
                    aria-hidden
                    className={`w-4 h-4 shrink-0 text-default-400 transition-transform ${
                      isOtherExpanded ? "rotate-0" : "-rotate-90"
                    }`}
                  />
                }
              />
            </div>
          }
        >
          <div className="flex flex-col gap-1.5">
            {others.map((otherDeck, otherIdx) => (
              <div
                key={`${otherDeck.deck_info}-${otherIdx}`}
                className="flex items-center gap-2 rounded-lg bg-content1 px-2 py-1.5"
              >
                <OpponentDeckLegendRow deck={otherDeck} />
              </div>
            ))}
          </div>
        </AccordionItem>
      </Accordion>
    );
  }

  return (
    <div
      onClick={() => onSelect(idx)}
      className={`flex items-center gap-2 rounded-xl px-3 py-1.5 cursor-pointer transition-colors duration-150 ${
        isSelected
          ? "bg-default-200 ring-1 ring-default-400"
          : "bg-default-100 hover:bg-default-200"
      }`}
    >
      <span
        className="w-2.5 h-2.5 rounded-full shrink-0"
        style={{ backgroundColor: color }}
      />
      <OpponentDeckLegendRow deck={deck} />
    </div>
  );
});

// 対戦相手のデッキ分析を表す円グラフ＋凡例＋詳細カードの表示・操作をまとめた共通コンポーネント。
// データ取得やフィルタUIは呼び出し側の責務とし、ここでは受け取った集計結果の描画のみを担当する。
export default function OpponentDeckDistributionChart({
  decks,
  isLoading,
  hasData,
  emptyMessage,
  replayEntryAnimation = false,
}: Props) {
  // 選択中のデッキ(凡例・スライスの位置)。詳細カードの中身はここから求める
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  // 円グラフのデータを差し替えるときの更新モード(react-chartjs-2 の updateMode)。
  // 選択の切り替えでは "none"(アニメ無し)、集計の切り替えでは既定のアニメにする
  // (理由は DeckUsagePanel の同名の state を参照)。
  const [chartUpdateMode, setChartUpdateMode] = useState<UpdateMode | undefined>(undefined);
  // 「その他」の内訳が開いているか。展開アイコンを既定の位置から動かして自前で描くため、
  // 向きを切り替えられるようアコーディオンを制御する（「その他」の行は常に高々1つ）。
  const [isOtherExpanded, setIsOtherExpanded] = useState(false);

  const chartRef = useRef<ChartJS<"pie">>(null);
  // 円グラフの入れ物(開閉後の寸法をすぐに持つ)と、開閉の動きの transform をかける要素
  const chartBoxRef = useRef<HTMLDivElement>(null);
  const chartFlipRef = useRef<HTMLDivElement>(null);

  // ▼ モーダル用の入場アニメ再生（replayEntryAnimation=false のページ内では一切使わない）
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const replayDoneRef = useRef(false);
  // モーダルでは開くアニメ中に見えてしまう「静止した満円」を隠しておき、スイープと同時に現す
  // （満円→空への逆戻りのちらつきを防ぐ）。ページ内では常に表示のままで挙動不変。
  const [chartHidden, setChartHidden] = useState(replayEntryAnimation);
  // モーダルでは円グラフ本体(<Pie>)を凡例より1フレーム遅らせて作る。
  // 凡例などの挿入・レイアウトと chart.js の初期化(キャンバス確保・初回描画)が同じタスクに重なると、
  // 着地直後に約200ms(CPU 4倍の実測)止まる。円グラフは入場アニメの再生まで隠しているので、
  // 遅らせても見た目は変わらない。
  const [pieReady, setPieReady] = useState(!replayEntryAnimation);
  // ▲

  // <Pie> が実際に描画される条件（下の return 分岐と一致）
  const chartWillRender = !(isLoading && !hasData) && decks.length > 0;

  // 対面率が低い（出現頻度が低い）デッキをまとめて「その他」として1件に集約する。
  // 集約前の個々のデッキは others に保持し、凡例側でアコーディオン展開して一覧できるようにする。
  const {
    items: displayDecks,
    colors: deckColors,
    softColors: deckColorsSoft,
  } = useMemo(() => buildOpponentDeckDisplay(decks), [decks]);

  // react-chartjs-2はマウント後にplugins prop自体の変更を反映しない
  // (useMemoで作り直しても、react-chartjs-2側が古いプラグインインスタンスを使い続けてしまう)ため、
  // プラグインは固定にし、描く内容はデータセットの独自プロパティ(下の chartData)で渡す。
  // データは描画のたびに同期されるので、プラグインは常に最新の state を見る。
  //
  // 外周に色バッジ付きで表示するスプライト画像（実際に登録されている分のみ。最大2体）
  // 「その他」など情報を持たないデッキは何も描画しない
  // 詳細カード表示中は選択デッキの情報を円の中心にまとめて表示するため、外周のバッジは消す
  const spritePlugin = useMemo(() => createPieSlicesSpritePlugin(), []);

  // 詳細カード表示中、選択中のデッキのスプライトと対面率を円の中心に表示する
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
  const [prevDecks, setPrevDecks] = useState(decks);
  if (prevDecks !== decks) {
    setPrevDecks(decks);
    setSelectedIdx(null);
    setChartUpdateMode(undefined);
  }

  // モーダルが開き切って寸法が確定したら、ネイティブの入場アニメ(animateRotate)を
  // reset()+update() で1回だけ再生し直す。ページ内(replayEntryAnimation=false)では何もしない。
  // 凡例などを入れたフレームを描き終えてから(2回目の rAF)、円グラフ本体を作る
  useEffect(() => {
    if (pieReady || !chartWillRender) return;
    let innerId = 0;
    const outerId = requestAnimationFrame(() => {
      innerId = requestAnimationFrame(() => setPieReady(true));
    });
    return () => {
      cancelAnimationFrame(outerId);
      cancelAnimationFrame(innerId);
    };
  }, [pieReady, chartWillRender]);

  useEffect(() => {
    if (!replayEntryAnimation || replayDoneRef.current) return;
    // <Pie> が実際に描画されるまで待つ
    if (!chartWillRender || !pieReady) return;

    const container = chartContainerRef.current;
    if (!container) return;

    let rafId = 0;
    const startTime = performance.now();
    let prevTop = Number.NaN;
    let prevWidth = -1;
    let prevHeight = -1;
    let stableFrames = 0;

    // 入場アニメを畳んだ状態から再生し、同時に（隠していたチャートを）現す
    const replay = (): boolean => {
      const chart = chartRef.current;
      if (!chart) return false;
      replayDoneRef.current = true;
      chart.reset(); // 各スライスを角度0(空)まで畳む
      chart.update(); // ネイティブの入場アニメで満円まで回す
      setChartHidden(false); // スイープ開始と同時に現す（満円→空の逆戻りを見せない）
      return true;
    };

    const tick = () => {
      const rect = container.getBoundingClientRect();
      // このモーダルは placement="bottom" の translateY スライドインで、開くアニメ中は
      // width/height が変わらず top だけが動く。そのため top も静止判定に含めないと
      // スライドの最中に「静止」と誤判定してしまう。
      if (
        Math.abs(rect.top - prevTop) < 0.5 &&
        Math.abs(rect.width - prevWidth) < 0.5 &&
        Math.abs(rect.height - prevHeight) < 0.5
      ) {
        stableFrames += 1;
      } else {
        stableFrames = 0;
      }
      prevTop = rect.top;
      prevWidth = rect.width;
      prevHeight = rect.height;

      // 寸法が数フレーム安定(=モーダル開き切り)、または保険として一定時間経過で再生する
      const settled = stableFrames >= 3 && rect.width > 0;
      const timedOut = performance.now() - startTime > 1500;
      if (settled || timedOut) {
        if (replay()) return;
        // タイムアウトしてもチャート未取得なら、隠しっぱなしを避けて表示だけ戻す
        if (timedOut) {
          setChartHidden(false);
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, [replayEntryAnimation, chartWillRender, pieReady, decks]);

  // 詳細表示を閉じて円グラフのみの表示に戻す
  const closeDetail = useCallback(() => {
    setSelectedIdx(null);
    setChartUpdateMode("none");
  }, []);

  // 凡例・スライスのタップ。同じ項目を再タップしたら詳細表示を消す。
  // 凡例の項目(メモ化)に渡すので、選択状態に依存しない形で作る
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

  // 円グラフのデータ。描画のたびに作り直すと、react-chartjs-2 が再描画のたびに
  // chart.update() を呼び、既定の更新アニメ(1000ms)で1秒間円グラフを描き直し続ける
  // (「その他」の内訳の開閉など、円グラフに関係の無い再描画でも)。中身が変わるときだけ作る。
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
      labels: displayDecks.map((d) => d.deck_info),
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
        tooltip: { enabled: false },
      },
    }),
    [],
  );

  if (isLoading && !hasData) {
    return (
      <div
        className="flex items-center justify-center"
        style={{ height: CHART_BOX_NORMAL.height }}
      >
        <span className="text-xs text-default-400">読み込み中...</span>
      </div>
    );
  }

  if (decks.length === 0) {
    return <DeckUsageEmptyState message={emptyMessage} />;
  }

  return (
    <>
      {/* グラフ領域＋詳細カード。選択時はグラフを左に寄せ、右側に詳細カードを表示する（グラフには重ねない） */}
      <div className="relative flex items-stretch gap-3">
        {/* 場所取り。幅・高さだけを CSS の transition で動かし、詳細カードと下の凡例を
            滑らかに動かす。円グラフ本体はこの上に重ねる(usePieChartFlip 参照) */}
        <div
          ref={chartContainerRef}
          className={`shrink-0 transition-all duration-300 ${tooltip ? "w-3/5" : "w-full"}`}
          style={{ height: containerHeight }}
        />
        {/* 円グラフ本体。寸法はアニメさせず開閉後の値(場所取りの w-3/5 と同じ 60%)を
            すぐに持ち、開閉の動きは中の要素の transform で見せる */}
        <div
          ref={chartBoxRef}
          onClick={handleChartAreaClick}
          className={`absolute left-0 top-0 transition-opacity duration-300 ${chartHidden ? "opacity-0 pointer-events-none" : isLoading ? "opacity-30" : "opacity-100"}`}
          style={{ width: tooltip ? "60%" : "100%", height: containerHeight }}
        >
          <div ref={chartFlipRef} className="h-full w-full">
            {pieReady && (
              <Pie
                ref={chartRef}
                data={chartData}
                options={chartOptions}
                plugins={[spritePlugin, centerSpritePlugin]}
                updateMode={chartUpdateMode}
              />
            )}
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
                {tooltip.deck.deck_info}
              </p>
              <div className="flex flex-col items-center gap-0.5">
                <span className="text-[0.625rem] font-bold text-default-400">対面率</span>
                <span className="text-lg font-black tabular-nums leading-none text-default-700">
                  {(tooltip.deck.usage_rate * 100).toFixed(1)}
                  <span className="text-xs font-bold">%</span>
                </span>
                <span className="text-[0.625rem] text-default-400">({tooltip.deck.count}件)</span>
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

      {/* 凡例リスト（スプライト画像 + デッキ名 + 対面率）。
          「その他」に集約された行だけは、集約前の個々のデッキをアコーディオンで展開して一覧できる。 */}
      <div className="flex flex-col gap-1.5">
        {displayDecks.map((deck, idx) => (
          <OpponentDeckLegendItem
            key={`${deck.deck_info}-${idx}`}
            deck={deck}
            idx={idx}
            color={deckColors[idx]}
            isSelected={selectedIdx === idx}
            // 内訳を持たない行には開閉状態を渡さない(開閉で全行を描き直さないように)
            isOtherExpanded={deck.others && deck.others.length > 0 ? isOtherExpanded : false}
            onSelect={selectDeck}
            onOtherExpandedChange={setIsOtherExpanded}
          />
        ))}
      </div>
    </>
  );
}

"use client";

import { useEffect, useId, useRef, useState } from "react";

import { LuCheck } from "react-icons/lu";

import DeckSprites from "@app/components/molecules/DeckSprites";

import { SelectableDeckOption } from "@app/hooks/useSelectableDecks";

// スプライトの枠(px)。ADR pokemon-sprite-size-and-gap の「デッキ選択(選択済み)」と同じ
const SPRITE_SIZE = 28;

// overlayOnWide で一覧を重ねて出す幅(Tailwind の lg と同じ)
const WIDE_QUERY = "(min-width: 1024px)";

// 重ねた一覧がはみ出してはいけない範囲を示す属性(ダッシュボードの段組みの入れ物に付ける)
export const OVERLAY_BOUNDARY_ATTR = "data-overlay-boundary";

// 一覧の寸法の見積もり(px)。上限は max-h-72、1行は min-h-10、ほかに p-1 と枠線、欄との間の mt-1.5
const LIST_MAX_HEIGHT = 288;
const LIST_ROW_HEIGHT = 40;
const LIST_CHROME_HEIGHT = 10;
const LIST_GAP = 6;

export type DeckPickerItem = { value: string; label: string };

type Props = {
  // 選んでいる値(items のどれかの value か、デッキの ID)
  value: string;
  // デッキより前に並べる特別な選択肢(「指定なし」「すべてのデッキ」など)。スプライトは出さない
  items: DeckPickerItem[];
  // 一覧に並べるデッキ(タブで分けたいまの側)
  options: SelectableDeckOption[];
  // 選んでいるデッキ。options に無くても(タブで別の側を見ているときも)欄に名前とスプライトを出す
  selectedDeck?: SelectableDeckOption;
  isLoading: boolean;
  // 候補の取得に失敗した(一覧に知らせて、読み込み直せるようにする)
  isError?: boolean;
  onRetry?: () => void;
  // 読み込み終わって options が空のときに出す文言(「利用中のデッキはありません」など)
  emptyLabel?: string;
  onChange: (value: string) => void;
  // 読み上げの名前(欄には「名前: 選んでいる値」で付ける)
  ariaLabel?: string;
  // sm はパネルの中の一段小さい欄(期間の欄と寸法を揃える)
  size?: "md" | "sm";
  /*
   * true なら、広い画面(lg 以上)では一覧を下の内容に重ねて出す(欄の高さを変えない)。
   * ダッシュボードは広い画面で CSS の段組み(columns-2)になっており、パネルの高さが変わると
   * パネルが左右の段へ並び直されて、開いた一覧ごと操作中のパネルが大きく動くため。
   * 重ねるときは外側を押すと閉じる。狭い画面では従来どおりその場に開く(スクロールの始まりの
   * タッチで閉じないよう、外側を押しても閉じない)。親が overflow で切り抜かないようにすること。
   *
   * 下に開くと data-overlay-boundary の付いた祖先(段組みの入れ物)の下端を越えるときは、上に開く。
   * 重ねた一覧でも段組みの下端を越えると段の高さが伸び、段組みの下の内容が開いている間だけ下がるため。
   */
  overlayOnWide?: boolean;
};

/*
 * デッキの選択。候補にもスプライトを出すため、素の <select> ではなく、押すと候補の一覧が
 * その場(欄の真下)に開く作りにしている。記録一覧の絞り込み・月毎の勝率推移・対戦相手のデッキ分析で使う。
 *
 * 一覧を浮かせて重ねる作り(react-select・HeroUI の Select)にしないのは、スクロールする場所
 * (絞り込みのシート・ダッシュボード)の中だから。浮かせたメニューは、スクロールで閉じたり位置が
 * ずれたりする(iOS で顕著。HeroUI のポップオーバーはスクロールで閉じる)。その場に開けば、
 * 周りと一緒にスクロールするだけで済む。
 * 一覧の中のスクロールは端で止めない(overscroll-behavior を付けない)。止めると、一覧の上を掴んでいる間は
 * 外側を送れなくなる。
 */
export default function DeckPicker({
  value,
  items,
  options,
  selectedDeck,
  isLoading,
  isError = false,
  onRetry,
  emptyLabel = "選べるデッキはありません",
  onChange,
  ariaLabel = "使用デッキ",
  size = "md",
  overlayOnWide = false,
}: Props) {
  const [open, setOpen] = useState(false);
  // 広い画面で一覧を上に開くか(開くときに決める)
  const [dropUp, setDropUp] = useState(false);
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const item = items.find((entry) => entry.value === value);
  const deck = item ? undefined : (selectedDeck ?? options.find((entry) => entry.id === value));
  const label = item?.label ?? deck?.name ?? (isLoading ? "読み込み中…" : "選択中のデッキ");

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  /*
   * 開く前の配置で、下に開いたときに段組みの下端を越えるかを見積もる(開いてから測ると、伸びた後の
   * 段組みを測ってしまう)。行数は開いた時点のもの。読み込み中は件数が分からないので上限で見積もる。
   * 上に開いても段組みの上端を越えるのは構わない(上へのはみ出しでは段は伸びない)。
   */
  const shouldDropUp = () => {
    const root = rootRef.current;
    if (!overlayOnWide || !root || !(window.matchMedia?.(WIDE_QUERY).matches ?? false)) return false;
    const boundary = root.closest(`[${OVERLAY_BOUNDARY_ATTR}]`);
    if (!boundary) return false;
    const rows = items.length + Math.max(options.length, 1);
    const listHeight = isLoading
      ? LIST_MAX_HEIGHT
      : Math.min(LIST_MAX_HEIGHT, rows * LIST_ROW_HEIGHT + LIST_CHROME_HEIGHT);
    const buttonBottom = root.getBoundingClientRect().bottom;
    return buttonBottom + LIST_GAP + listHeight > boundary.getBoundingClientRect().bottom;
  };

  const toggle = () => {
    if (!open) setDropUp(shouldDropUp());
    setOpen((prev) => !prev);
  };

  /*
   * 開いた一覧がはみ出していたら、見える位置までスクロールする。開いたときに1回だけ。
   * ref のコールバックで行うと、描画のたびに関数が作り直されて毎回呼ばれ、一覧を開いている間は
   * 外側を端まで送れなくなる(シートの本文は端に着くと再描画する。useScrollEdges)。
   */
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [open]);

  // 重ねて出しているとき(広い画面)は、外側を押す・Esc で閉じる。重ねた一覧が開いたままだと、
  // 下の内容を覆い続けるため
  useEffect(() => {
    if (!open || !overlayOnWide) return;
    const isOverlaid = () => window.matchMedia?.(WIDE_QUERY).matches ?? false;
    const onPointerDown = (event: PointerEvent) => {
      if (!isOverlaid()) return;
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOverlaid()) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, overlayOnWide]);

  /*
   * デッキ名など、長くなり得る文字の入れ物。幅に収まらない分は … で省く。
   *
   * truncate だけでは足りない。省略されて見えても、要素の「中身の最小幅」は全文の幅のまま外へ伝わり、
   * それが包むシート(HeroUI のモーダルは flex の子で、既定で中身の最小幅より狭くならない)を押し広げて、
   * 左右の余白(mx-1)が消える(2026-12-13、Android で一覧を開くとシートの幅が変わった)。min-w-0 でも直らない。
   * 幅を 0 にして flex-1 で残りを埋めると、外へ伝える幅が 0 になる。
   */
  const labelClass = "w-0 flex-1 truncate";

  const small = size === "sm";
  const buttonClass = small
    ? "h-9 rounded-lg pl-3 pr-7 text-xs"
    : "h-11 rounded-xl pl-4 pr-10 text-sm";
  const rowClass = (selected: boolean) =>
    `flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left font-bold active:opacity-70 ${
      small ? "text-xs" : "text-sm"
    } ${selected ? "bg-default-100 text-primary" : "text-default-700"}`;

  return (
    <div ref={rootRef} className="relative flex flex-col gap-1.5">
      <button
        type="button"
        // 読み上げで選んでいる値も伝わるよう、名前に値を入れる
        aria-label={`${ariaLabel}: ${label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={toggle}
        className={`relative flex w-full items-center gap-2 border border-default-200 bg-default-100 text-left font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50 ${buttonClass}`}
      >
        {deck && <DeckSprites sprites={deck.sprites} size={SPRITE_SIZE} className="-ml-1" />}
        <span className={labelClass}>{label}</span>
        <span
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-default-400 transition-transform ${
            small ? "right-2 text-[0.625rem]" : "right-3 text-xs"
          } ${open ? "rotate-180" : ""}`}
        >
          ▼
        </span>
      </button>

      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={`${ariaLabel}の候補`}
          className={`max-h-72 overflow-y-auto rounded-xl border border-default-200 bg-content1 p-1 ${
            overlayOnWide
              ? // 上に開いたときは、開いたときのスクロール(scrollIntoView)で固定のヘッダー(PC で約 112px)の下に
                // 一覧の上端が隠れないよう、上に余白を取る
                `lg:absolute lg:inset-x-0 lg:z-30 lg:shadow-lg ${dropUp ? "lg:bottom-full lg:mb-1.5 lg:scroll-mt-32" : "lg:top-full lg:mt-1.5"}`
              : ""
          }`}
        >
          {items.map((entry) => (
            <button
              key={entry.value || "none"}
              type="button"
              role="option"
              aria-selected={value === entry.value}
              onClick={() => choose(entry.value)}
              className={rowClass(value === entry.value)}
            >
              <span className={labelClass}>{entry.label}</span>
              {value === entry.value && <LuCheck className="shrink-0" />}
            </button>
          ))}

          {/* 候補の読み込み中・取得の失敗 */}
          {isLoading && options.length === 0 && (
            <div className={`px-3 py-2 text-default-400 ${small ? "text-xs" : "text-sm"}`}>読み込み中…</div>
          )}
          {isError && !isLoading && (
            <div className={`flex items-center gap-2 px-3 py-2 text-default-500 ${small ? "text-xs" : "text-sm"}`}>
              <span className="flex-1">デッキの一覧を読み込めませんでした</span>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="shrink-0 rounded-full bg-default-100 px-3 py-1 font-bold text-default-600 active:opacity-70"
                >
                  再読み込み
                </button>
              )}
            </div>
          )}

          {!isLoading && !isError && options.length === 0 && (
            <div className={`px-3 py-2 text-default-400 ${small ? "text-xs" : "text-sm"}`}>{emptyLabel}</div>
          )}

          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              role="option"
              aria-selected={value === option.id}
              onClick={() => choose(option.id)}
              className={rowClass(value === option.id)}
            >
              <DeckSprites sprites={option.sprites} size={SPRITE_SIZE} loading="lazy" />
              <span className={labelClass}>{option.name}</span>
              {value === option.id && <LuCheck className="shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

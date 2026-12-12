"use client";

import { useEffect, useId, useRef, useState } from "react";

import { LuCheck } from "react-icons/lu";

import DeckSprites from "@app/components/molecules/DeckSprites";

import { SelectableDeckOption } from "@app/hooks/useSelectableDecks";

// スプライトの枠(px)。ADR pokemon-sprite-size-and-gap の「デッキ選択(選択済み)」と同じ
const SPRITE_SIZE = 28;

// overlayOnWide で一覧を重ねて出す幅(Tailwind の lg と同じ)
const WIDE_QUERY = "(min-width: 1024px)";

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
  onChange,
  ariaLabel = "使用デッキ",
  size = "md",
  overlayOnWide = false,
}: Props) {
  const [open, setOpen] = useState(false);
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
        onClick={() => setOpen((prev) => !prev)}
        className={`relative flex w-full items-center gap-2 border border-default-200 bg-default-100 text-left font-bold text-default-700 focus:outline-none focus:ring-2 focus:ring-primary/50 ${buttonClass}`}
      >
        {deck && <DeckSprites sprites={deck.sprites} size={SPRITE_SIZE} className="-ml-1" />}
        <span className="truncate">{label}</span>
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
            overlayOnWide ? "lg:absolute lg:inset-x-0 lg:top-full lg:z-30 lg:mt-1.5 lg:shadow-lg" : ""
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
              <span className="flex-1 truncate">{entry.label}</span>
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
              <span className="flex-1 truncate">{option.name}</span>
              {value === option.id && <LuCheck className="shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

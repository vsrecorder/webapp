"use client";

import { useEffect, useRef, useState } from "react";
import { LuListChecks } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import DeckSprites from "@app/components/molecules/DeckSprites";
import { nextTryShortSource } from "@app/components/molecules/NextTryList";

import { MatchNextTryType } from "@app/types/match_next_try";
import { H_SCROLL_ROW } from "@app/utils/hScrollRow";

type Props = {
  items: MatchNextTryType[];
};

/*
 * ホームの記録中カードに出す「次に試すこと：」(2026-12-22、運営者の依頼)。
 *
 * 1件ずつ横に並べ、指でスライドして切り替える(scroll-snap)。件数が2件以上なら右上に点を出す。
 * 点は押しても切り替えられる(マウスで横に送れない PC 向け)。
 *
 * 箱の高さは 66px で固定する(骨格 recording_now_with_try と揃える)。
 * 各スライドは 見出し(16px)+ スプライト(28px)と本文(2行 = 32px)。
 */
export default function NextTrySlides({ items }: Props) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  // 2件目以降を見たかを1回だけ数える
  const swipeSent = useRef(false);

  useEffect(() => {
    if (index === 0 || swipeSent.current) return;
    swipeSent.current = true;
    sendGAEvent("event", "next_try_notes_swipe", { place: "recording_now", count: items.length });
  }, [index, items.length]);

  if (items.length === 0) return null;

  const multiple = items.length > 1;

  function handleScroll() {
    const row = rowRef.current;
    if (!row || row.clientWidth === 0) return;
    const next = Math.round(row.scrollLeft / row.clientWidth);
    setIndex(Math.min(Math.max(next, 0), items.length - 1));
  }

  function goTo(i: number) {
    const row = rowRef.current;
    if (!row) return;
    row.scrollTo({ left: i * row.clientWidth, behavior: "smooth" });
  }

  return (
    <div className="relative h-[66px] overflow-hidden rounded-lg bg-default-100">
      <div
        ref={rowRef}
        onScroll={multiple ? handleScroll : undefined}
        className={`flex h-full snap-x snap-mandatory ${H_SCROLL_ROW} [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}
        aria-roledescription={multiple ? "カルーセル" : undefined}
      >
        {items.map((item, i) => (
          <div
            key={item.match_id}
            className="flex h-full w-full shrink-0 snap-start snap-always flex-col gap-0.5 px-3 py-2"
            aria-roledescription={multiple ? "スライド" : undefined}
            aria-label={multiple ? `${i + 1}件目（全${items.length}件）` : undefined}
          >
            {/* 幅が狭いので勝敗は省き、見出しは切らずに出どころの側を切る。点のぶん右を空ける */}
            <p
              className={`flex min-w-0 items-center gap-1 text-[11px] leading-4 text-default-500 ${multiple ? "pr-10" : ""}`}
            >
              <LuListChecks className="h-3.5 w-3.5 shrink-0" />
              <span className="shrink-0">前回の「次に試すこと」</span>
              <span className="truncate">・ {nextTryShortSource(item)}</span>
            </p>
            {/* 相手のデッキのスプライト(28px)と本文(2行 = 32px)。
                付けていない対戦でも枠は出す(詳細ページ・対戦結果の一覧と同じく unknown で埋める) */}
            <div className="flex min-w-0 items-center gap-2">
              <DeckSprites sprites={item.pokemon_sprites} size={28} />
              <p className="line-clamp-2 min-w-0 text-xs font-bold leading-4">{item.text}</p>
            </div>
          </div>
        ))}
      </div>

      {multiple && (
        <div className="absolute right-2 top-1.5 flex items-center">
          {items.map((item, i) => (
            <button
              key={item.match_id}
              type="button"
              aria-label={`${i + 1}件目を表示`}
              aria-current={i === index ? "true" : undefined}
              className="flex h-5 w-3.5 items-center justify-center"
              onClick={() => goTo(i)}
            >
              <span
                className={`block h-1.5 w-1.5 rounded-full transition-colors ${i === index ? "bg-primary" : "bg-default-300"}`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

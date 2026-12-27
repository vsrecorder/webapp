"use client";

import { addToast } from "@heroui/react";
import { sendGAEvent } from "@next/third-parties/google";

import { LuCopy } from "react-icons/lu";

type Props = {
  // コピーする出典の一行
  text: string;
  // 計測(GA の citation_copy の placement)に使う、ページの種類の名前(例: cityleague_date)
  placement: string;
};

// 出典の一行をクリップボードへコピーするボタン
export default function CitationCopyButton({ text, placement }: Props) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ title: "出典をコピーしました", color: "success", timeout: 2000 });
      sendGAEvent("event", "citation_copy", { placement });
    } catch {
      addToast({ title: "コピーに失敗しました", color: "danger", timeout: 3000 });
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-default-100 px-2.5 text-tiny font-bold text-default-700 hover:bg-default-200 active:opacity-70"
    >
      <LuCopy className="text-xs" aria-hidden />
      出典をコピー
    </button>
  );
}

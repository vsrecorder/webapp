"use client";

import { Accordion, AccordionItem } from "@heroui/react";
import { LuSlidersHorizontal } from "react-icons/lu";

import { useAccordionMotion } from "@app/hooks/useAccordionMotion";

import { focusTriggerOnPress } from "@app/utils/accordionFocus";

/*
 * クイック記録(templates/QuickRecordCreate)の、データによらず変わらない部分。
 * 骨格(Skeleton/QuickRecordSkeleton)と同じものを使い、切り替わっても位置が動かないようにする。
 */

export function QuickRecordHeading() {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-lg font-bold">1戦目を記録しよう</h1>
      <p className="text-sm text-default-500">
        相手のデッキ名・先攻/後攻・勝敗だけで
        <br />
        作成できます。
      </p>
    </div>
  );
}

export function UsedDeckLabel() {
  return (
    <span className="text-sm font-medium text-default-700">
      使用デッキ
      <span className="text-tiny text-default-400 ml-1">（任意）</span>
    </span>
  );
}

// 選択中の使用デッキの枠
export const SELECTED_DECK_BOX_CLASS =
  "flex items-center gap-3 rounded-xl border border-success-200 bg-success-50 px-3 py-2.5";

export function RequiredLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-sm font-medium text-default-700">
      {children}
      <span className="text-danger ml-0.5">*</span>
    </span>
  );
}

// アイコン枠がタップできることに気づかれにくいため、常に案内を出す
export function SpriteSelectNote() {
  return (
    <span className="text-tiny text-default-400 -mt-1">
      アイコン枠をタップするとポケモンを選べます（任意）
    </span>
  );
}

// 「詳細を追加」。アコーディオンだと分かるよう splitted のカード＋開閉インジケータで表示する
export function QuickRecordDetailAccordion({ children }: { children?: React.ReactNode }) {
  const motionProps = useAccordionMotion();

  return (
    <Accordion variant="splitted" className="px-0">
      <AccordionItem
        key="detail"
        aria-label="詳細を追加"
        motionProps={motionProps}
        onPress={focusTriggerOnPress}
        startContent={<LuSlidersHorizontal className="w-5 h-5 text-primary" />}
        title={<span className="text-sm font-bold">詳細を追加</span>}
        subtitle={
          <span className="text-xs text-default-400">
            イベント種別・サイド数・メモ（任意）
          </span>
        }
        classNames={{
          base: "px-3 shadow-sm border border-default-200",
          trigger: "py-3",
        }}
      >
        {children}
      </AccordionItem>
    </Accordion>
  );
}

export function QuickRecordFootnote() {
  return (
    <p className="text-xs text-default-400 text-center">
      サイド数などはあとから記録の詳細ページで変更できます
    </p>
  );
}

import { Skeleton } from "@heroui/react";

/*
 * レギュレーションのセグメントの骨格。実体(RegulationSegmentedControl)と同じ枠に、
 * 取得前のフォールバック(スタンダード/エクストラ/殿堂/その他)と同じ4つを置く。
 * セグメント1つの高さは leading-4(1rem) + py-2(1rem) + 枠(2px) = calc(2rem + 2px) = 34px。
 * 枠だけが rem ではないので、h-8.5(2.125rem)と書くとルートの文字サイズを上げる帯で
 * 0.25px ずれる。calc でそのまま持つ。
 */
export default function RegulationSegmentedControlSkeleton() {
  return (
    <div className="grid grid-cols-4 gap-1 rounded-xl border border-divider bg-default-100 p-1">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-[calc(2rem+2px)] rounded-lg" />
      ))}
    </div>
  );
}

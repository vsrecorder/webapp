import { Skeleton } from "@heroui/react";

import HScrollRow from "@app/components/atoms/HScrollRow";

/*
 * クイック記録の、デッキの候補を横に並べた列(使用デッキ・相手のデッキ)の骨格。
 * 名前の行は、実体の文字(0.625rem・leading-snug)と同じ高さの行の中に棒を置く。
 */
export default function DeckCandidateRowSkeleton({ count }: { count: number }) {
  return (
    <HScrollRow className="flex gap-2 py-1">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          className="shrink-0 w-24 rounded-xl border-2 border-default-200 bg-default-50 py-2 px-2 flex flex-col items-center gap-1"
        >
          <Skeleton className="w-full h-9 rounded-lg" />
          <span className="flex w-full items-center text-[0.625rem] leading-snug">
            <Skeleton className="h-2.5 w-full rounded-md" />
            {/* 行の高さを文字のあるときと同じにする */}
            &#8203;
          </span>
        </div>
      ))}
    </HScrollRow>
  );
}

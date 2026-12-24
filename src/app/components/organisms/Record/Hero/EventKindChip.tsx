import { Chip } from "@heroui/react";

import { EventKind } from "@app/components/molecules/EventIcon";

/*
 * ヒーローのチップ行の先頭に置く、イベント種別のチップ。公式イベントは種別チップを持たない。
 * 実体(RecordHero)と骨格(RecordHeroSkeleton)で共有する。タグの折り返す位置がこの幅で
 * 変わるので、骨格もまったく同じものを置く。
 */
export default function EventKindChip({ kind }: { kind: EventKind }) {
  if (kind === "tonamel") {
    return (
      <Chip
        size="sm"
        variant="flat"
        className="h-5 bg-orange-100 text-[0.625rem] font-bold text-orange-500"
      >
        Tonamel
      </Chip>
    );
  }

  if (kind === "unofficial") {
    return (
      <Chip
        size="sm"
        variant="flat"
        className="h-5 gap-0.5 bg-default-200 pl-1.5 text-[0.625rem] font-bold text-default-600"
      >
        自由形式
      </Chip>
    );
  }

  return null;
}

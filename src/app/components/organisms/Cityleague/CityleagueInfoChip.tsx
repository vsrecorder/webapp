import { Chip } from "@heroui/react";

/*
 * 大会カードの見出しに並べるチップ(リーグ区分・都道府県・環境)。
 * 骨格(CityleagueResultSkeleton)も同じ部品で場所を取るので、折り返す位置まで実体とそろう。
 */
export default function CityleagueInfoChip({ children }: { children: React.ReactNode }) {
  return (
    <Chip size="sm" radius="md" variant="bordered">
      <small className="font-bold">{children}</small>
    </Chip>
  );
}

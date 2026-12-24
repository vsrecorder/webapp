import { Skeleton } from "@heroui/react";

/*
 * チップの骨格。渡したチップと寸分違わない大きさのバーを出す。
 *
 * チップの幅は文字の長さで決まり、折り返しの行数もそれで変わる。中身が分かっているときは
 * 本物のチップを見えない形で敷き、その大きさをそのまま骨格にする。
 */
export default function ChipSkeleton({ children }: { children: React.ReactNode }) {
  return (
    <Skeleton aria-hidden classNames={{ base: "rounded-full", content: "flex" }}>
      {children}
    </Skeleton>
  );
}

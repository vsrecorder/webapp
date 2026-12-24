import { Skeleton } from "@heroui/react";

/*
 * まとまり1つぶんの骨格。中身を見えない形で敷いて、同じ大きさの箱にする。
 * 中にあるリンクやボタンは inert で触れなくする。skeleton でなければ中身をそのまま出すので、
 * 実体と骨格を1つの部品で書ける(0件の案内 DeckListEmpty・RecordListEmpty)。
 */
export default function BlockSkeleton({
  skeleton,
  className,
  children,
}: {
  skeleton: boolean;
  // 箱の角丸。幅を決める必要があるときもここに足す
  className: string;
  children: React.ReactNode;
}) {
  if (!skeleton) return <div className={className}>{children}</div>;

  return (
    <Skeleton aria-hidden className={className}>
      <div inert>{children}</div>
    </Skeleton>
  );
}

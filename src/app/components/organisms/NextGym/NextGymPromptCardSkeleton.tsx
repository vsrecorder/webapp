import { Card, CardBody } from "@heroui/react";

import {
  NextGymPromptPlacement,
  nextGymPromptCardProps,
} from "@app/components/organisms/NextGym/nextGymPromptCardProps";

/*
 * 案A「次はどこで対戦する？」の骨格。ホームと記録詳細で使う(SECOND_WEEK_PLAN.md)。
 *
 * 実体(NextGymPromptCard)は表示の計測を送るので、骨格として描かずに同じ寸法の骨格を別に持つ
 * (おかえりカードと同じ事情)。実体は中身によらず行の数が同じ(お店の名前・予定は1行で切る)
 * なので、骨格も1種類でよい。各行の高さは実体と同じ指定にしてある。
 */
export default function NextGymPromptCardSkeleton({
  placement,
}: {
  placement: NextGymPromptPlacement;
}) {
  return (
    <Card {...nextGymPromptCardProps(placement)} data-testid="next-gym-prompt-skeleton">
      <CardBody className="flex flex-col gap-2 p-4">
        {/* 見出しと × (h-6) */}
        <div className="flex h-6 items-center justify-between gap-2">
          <div className="h-2.5 w-36 rounded-full bg-primary/20 animate-pulse" />
          <div className="h-6 w-6 rounded-full bg-default-100 animate-pulse" />
        </div>

        {/* お店の名前(text-base = 24px)と予定(text-xs = 16px) */}
        <div className="flex flex-col gap-0.5">
          <div className="flex h-6 items-center">
            <div className="h-4 w-40 rounded-md bg-default-200 animate-pulse" />
          </div>
          <div className="flex h-4 items-center">
            <div className="h-3 w-52 rounded-md bg-default-200 animate-pulse" />
          </div>
        </div>

        {/* ボタンの行(h-8) */}
        <div className="flex h-8 items-center justify-center gap-2">
          <div className="h-8 w-36 rounded-full bg-primary/20 animate-pulse" />
          <div className="h-8 w-28 rounded-full bg-default-100 animate-pulse" />
        </div>
      </CardBody>
    </Card>
  );
}

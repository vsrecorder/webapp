import { Card, CardBody } from "@heroui/react";

/*
 * 案B「次の対戦」のホームでの骨格(SECOND_WEEK_PLAN.md)。
 *
 * 実体(NextBattleCard)は表示の計測を送るので、同じ寸法の骨格を別に持つ。
 * 当日は「今日の対戦を記録する」のボタン(40px)が増えるので、前回描いたほうの
 * ブロックID(next_battle / next_battle_today)で選ぶ。
 */
export default function NextBattleCardSkeleton({ withRecordButton = false }: { withRecordButton?: boolean }) {
  return (
    <Card className="border-2 border-primary bg-primary/5">
      <CardBody className="flex flex-col gap-2 p-4">
        {/* 見出し(h-6) */}
        <div className="flex h-6 items-center">
          <div className="h-2.5 w-28 rounded-full bg-primary/20 animate-pulse" />
        </div>

        {/* 予定の行(Myジムのパネルの行と同じ高さ) */}
        <div className="h-[52px] rounded-xl bg-default-100 animate-pulse" />

        {/* 当日の記録ボタン(Button md = 40px) */}
        {withRecordButton && <div className="h-10 rounded-full bg-primary/20 animate-pulse" />}
      </CardBody>
    </Card>
  );
}

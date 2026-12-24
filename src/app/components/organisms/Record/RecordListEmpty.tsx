"use client";

import { Button, Link } from "@heroui/react";
import { LuClipboardList, LuFilePen } from "react-icons/lu";

import BlockSkeleton from "@app/components/atoms/BlockSkeleton";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import { RecordsTab } from "@app/utils/recordListPrefs";

const DESCRIPTIONS: Record<RecordsTab, string> = {
  all: "公式・Tonamel・自由形式の対戦記録を管理できます",
  official: "公式イベントの対戦記録を管理できます",
  tonamel: "Tonamelイベントの対戦記録を管理できます",
  unofficial: "自由形式でイベントの対戦記録を管理できます",
};

const STEPS: Record<RecordsTab, string> = {
  all: "下のボタンから記録を作成してください",
  official: "下のボタンから開催日・イベント・デッキを選択して記録を作成してください",
  tonamel: "下のボタンから開催日・TonamelイベントID・デッキを選択して記録を作成してください",
  unofficial: "下のボタンから開催日・イベント名・デッキを入力して記録を作成してください",
};

/*
 * 記録一覧が0件のときの案内。実体(Records)と骨格(RecordListPageSkeleton)で共有する。
 *
 * 骨格では、案内の中身を見えない形で敷いて同じ大きさの箱・棒にする。文をそのまま見せないのは、
 * 前に開いたあとに記録を付けていると、0件だと誤って伝えることになるため(DeckListEmpty と同じ)。
 */
export default function RecordListEmpty({
  eventType,
  skeleton = false,
}: {
  eventType: RecordsTab;
  skeleton?: boolean;
}) {
  const text = (value: string) => (skeleton ? <TextSkeleton>{value}</TextSkeleton> : value);

  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <BlockSkeleton skeleton={skeleton} className="rounded-full">
          <div className="p-4 rounded-full bg-primary/10">
            <LuClipboardList className="w-12 h-12 text-primary" />
          </div>
        </BlockSkeleton>
        <div className="flex flex-col gap-1">
          <p className="font-bold text-lg">{text("記録を作成しましょう")}</p>
          <p className="text-sm text-default-500">{text(DESCRIPTIONS[eventType])}</p>
        </div>
      </div>

      <div className="w-full max-w-sm flex flex-col gap-3">
        <p className="text-xs font-bold text-center text-default-400 uppercase tracking-wider">
          {text("記録の作成方法")}
        </p>
        <div className="flex flex-col gap-2">
          <BlockSkeleton skeleton={skeleton} className="rounded-xl">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-default-100">
              <div className="shrink-0 w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
                1
              </div>
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-bold">デッキを登録する</p>
                <p className="text-xs text-default-500">
                  まだデッキを登録していない場合は先に
                  <Link
                    href="/decks"
                    className="text-xs text-primary"
                    underline="always"
                  >
                    デッキページ
                  </Link>
                  で登録してください
                </p>
              </div>
            </div>
          </BlockSkeleton>
          <BlockSkeleton skeleton={skeleton} className="rounded-xl">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-default-100">
              <div className="shrink-0 w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
                2
              </div>
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-bold">記録を作成する</p>
                <p className="text-xs text-default-500">
                  {STEPS[eventType]}
                </p>
              </div>
            </div>
          </BlockSkeleton>
        </div>
      </div>

      <BlockSkeleton skeleton={skeleton} className="rounded-full">
        <Button
          as={Link}
          href={`/records/create?event_type=${eventType === "all" ? "official" : eventType}`}
          color="primary"
          size="md"
          radius="full"
          startContent={<LuFilePen className="w-4 h-4" />}
          className="font-bold shadow-md"
        >
          記録を作成する
        </Button>
      </BlockSkeleton>
    </div>
  );
}

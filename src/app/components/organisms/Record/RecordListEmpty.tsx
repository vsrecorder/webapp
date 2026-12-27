"use client";

import { Button, Link } from "@heroui/react";
import { LuClipboardList, LuFilePen } from "react-icons/lu";

import BlockSkeleton from "@app/components/atoms/BlockSkeleton";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import { RecordsTab } from "@app/utils/recordListPrefs";

/*
 * 文は、折れてよい位置で区切った句の並びで持つ(下の phrases が句ごとに inline-block にする)。
 * そのまま流すと、幅の狭い端末で「…対戦記録を管／理できます」「…記録の詳細であ／とから足せます」
 * のように語の途中で折れる。
 */
const DESCRIPTIONS: Record<RecordsTab, string[]> = {
  all: ["公式・Tonamel・自由形式の", "対戦記録を管理できます"],
  official: ["公式イベントの", "対戦記録を管理できます"],
  tonamel: ["Tonamelイベントの", "対戦記録を管理できます"],
  unofficial: ["自由形式でイベントの", "対戦記録を管理できます"],
};

// 種別のタブ(公式イベント・Tonamel・自由形式)が0件のときの、作成の手順の文
const STEPS: Record<Exclude<RecordsTab, "all">, string[]> = {
  official: ["下のボタンから", "開催日・イベントを選んで", "記録を作成してください"],
  tonamel: ["下のボタンから", "開催日・", "TonamelイベントIDを", "入力して", "記録を作成してください"],
  unofficial: ["下のボタンから", "開催日・イベント名を入力して", "記録を作成してください"],
};

function phrases(parts: string[]) {
  return parts.map((part) => (
    <span key={part} className="inline-block">
      {part}
    </span>
  ));
}

/*
 * どの0件かで、案内を3通りに出し分ける。
 *
 *   first … 「すべて」のタブが0件(デッキで絞っていない)。記録が1件も無い人なので、ホームや
 *           バトルレポートと同じく、最初の1戦用のクイック記録(/records/quick)へ案内する。
 *           以前は「1 デッキを登録する → 2 記録を作成する」と出して通常の作成画面(5項目)へ
 *           進めていたが、デッキの登録は必須ではなく、いちばん遠回りの道を勧めていた。
 *   tab   … 種別のタブが0件。その種別の作成画面へ進める(ほかの種別には記録があるかもしれない)。
 *   deck  … デッキ詳細・デッキの記録一覧モーダルの中で0件。そのデッキを選んだ状態で進める。
 *           デッキはもうあるので、デッキ登録の手順は出さない。
 */
export type RecordListEmptyMode = "first" | "tab" | "deck";

export function recordListEmptyMode(eventType: RecordsTab, deckId: string): RecordListEmptyMode {
  if (deckId) return "deck";
  return eventType === "all" ? "first" : "tab";
}

// 押した先。クイック記録は記録が1件でもある人を通常の作成画面へ送る(使用デッキは引き継ぐ)ので、
// デッキの「すべて」のタブはクイック記録へ向けておけば、どちらの人にも合う。
export function recordListEmptyHref(eventType: RecordsTab, deckId: string): string {
  const deckQuery = deckId ? `deck_id=${encodeURIComponent(deckId)}` : "";

  if (eventType === "all") return deckQuery ? `/records/quick?${deckQuery}` : "/records/quick";

  return `/records/create?event_type=${eventType}${deckQuery ? `&${deckQuery}` : ""}`;
}

const PRIMARY_LABEL: Record<RecordListEmptyMode, string> = {
  first: "10秒で1戦を記録する",
  tab: "記録を作成する",
  deck: "このデッキで記録を作成する",
};

function Step({
  skeleton,
  number,
  title,
  children,
}: {
  skeleton: boolean;
  number: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <BlockSkeleton skeleton={skeleton} className="rounded-xl">
      <div className="flex items-start gap-3 p-3 rounded-xl bg-default-100">
        <div className="shrink-0 w-6 h-6 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center">
          {number}
        </div>
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-bold">{title}</p>
          <p className="text-xs text-default-500">{children}</p>
        </div>
      </div>
    </BlockSkeleton>
  );
}

/*
 * 記録一覧が0件のときの案内。実体(Records)と骨格(RecordListPageSkeleton)で共有する。
 *
 * 骨格では、案内の中身を見えない形で敷いて同じ大きさの箱・棒にする。文をそのまま見せないのは、
 * 前に開いたあとに記録を付けていると、0件だと誤って伝えることになるため(DeckListEmpty と同じ)。
 */
export default function RecordListEmpty({
  eventType,
  deckId = "",
  skeleton = false,
}: {
  eventType: RecordsTab;
  // デッキ詳細・デッキの記録一覧モーダルの中なら、そのデッキの ID
  deckId?: string;
  skeleton?: boolean;
}) {
  const text = (value: React.ReactNode) => (skeleton ? <TextSkeleton>{value}</TextSkeleton> : value);
  const mode = recordListEmptyMode(eventType, deckId);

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
          <p className="text-sm text-default-500">{text(phrases(DESCRIPTIONS[eventType]))}</p>
        </div>
      </div>

      {mode !== "deck" && (
        <div className="w-full max-w-sm flex flex-col gap-3">
          <p className="text-xs font-bold text-center text-default-400 uppercase tracking-wider">
            {text("記録の作成方法")}
          </p>
          {mode === "first" ? (
            <div className="flex flex-col gap-2">
              <Step skeleton={skeleton} number={1} title="まず1戦を記録する">
                {phrases(["相手のデッキ・", "先攻/後攻・", "勝敗だけで、", "10秒で残せます"])}
              </Step>
              <Step skeleton={skeleton} number={2} title="くわしい内容はあとから">
                {phrases(["使用デッキやメモは、", "記録の詳細であとから足せます"])}
              </Step>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Step skeleton={skeleton} number={1} title="記録を作成する">
                {phrases(STEPS[eventType as Exclude<RecordsTab, "all">])}
              </Step>
              <Step skeleton={skeleton} number={2} title="使用デッキも残すなら">
                <span className="inline-block">
                  <Link href="/decks" className="text-xs text-primary" underline="always">
                    デッキページ
                  </Link>
                  で登録しておくと、
                </span>
                {phrases(["記録のときに選べます", "(あとから付けることもできます)"])}
              </Step>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col items-center gap-3">
        <BlockSkeleton skeleton={skeleton} className="rounded-full">
          <Button
            as={Link}
            href={recordListEmptyHref(eventType, deckId)}
            color="primary"
            size="md"
            radius="full"
            startContent={<LuFilePen className="w-4 h-4" />}
            className="font-bold shadow-md"
          >
            {PRIMARY_LABEL[mode]}
          </Button>
        </BlockSkeleton>
        {mode === "first" && (
          // 大会の記録として最初から残したい人の道(公式イベントの作成画面)
          <BlockSkeleton skeleton={skeleton} className="rounded-md">
            <Link
              href="/records/create?event_type=official"
              className="text-xs text-default-500"
              underline="always"
            >
              イベントを選んで記録する
            </Link>
          </BlockSkeleton>
        )}
      </div>
    </div>
  );
}

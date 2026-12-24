"use client";

import { Card, CardBody, CardHeader, Chip } from "@heroui/react";
import { LuCalendar, LuLink } from "react-icons/lu";

import ChipSkeleton from "@app/components/atoms/ChipSkeleton";
import PulseBar from "@app/components/atoms/PulseBar";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import DeckSpritesSkeleton from "@app/components/molecules/Skeleton/DeckSpritesSkeleton";
import { DeckCardDetailRowSkeleton } from "@app/components/organisms/Deck/DeckCardDetailRow";
import {
  DeckDetailTopBar,
  DeckPageUrlHint,
} from "@app/components/organisms/Deck/DeckDetailParts";
import { DeckKizunaPanelSkeleton } from "@app/components/organisms/Deck/DeckKizunaPanel";
import { DeckValueMeterSkeleton } from "@app/components/organisms/Deck/DeckValueMeter";
import DeckCodeCardSkeleton, {
  DeckCodeEmptySkeleton,
} from "@app/components/organisms/Deck/Skeleton/DeckCodeCardSkeleton";
import { useDeckSkeletonHint } from "@app/components/organisms/Deck/Skeleton/DeckSkeletonHintProvider";
import DeckUsageStatSkeleton from "@app/components/organisms/Deck/Skeleton/DeckUsageStatSkeleton";

import { formatJSTDateWithWeekday } from "@app/utils/date";

/*
 * デッキ詳細(DeckById)の骨格。/decks/[id] の Suspense 境界(loading.tsx)と、
 * サーバで取れずにクライアントが取り直しているあいだの両方で使う。
 *
 * 実体と同じ順・同じ余白で並べ、切り替わっても位置が動かないようにする。固定の文言と
 * 上部バーは実物を出し、データの入る所だけを棒にする。実体のレイアウトを変えたら
 * ここも追従させること。
 *
 * デッキによって出るものが変わる所(アーカイブ済みのチップ・対戦成績・価値メーター・きずな・
 * デッキコード)は、手がかり(DeckSkeletonHintProvider)に合わせる。手がかりの無い項目は、
 * 記録が10戦以上あり、デッキコードもあるデッキの形にする(違うデッキでは、届いたときに
 * 下がずれる)。バージョン履歴から下は、画面のずっと下なので置かない。
 */
export default function DeckDetailSkeleton({
  valueMeterEnabled = false,
}: {
  valueMeterEnabled?: boolean;
}) {
  const { createdAt, isArchived, hasDeckCode, usage, kizunaLevel, envWinRate } =
    useDeckSkeletonHint();

  return (
    <div
      className="pb-3 mx-auto flex w-full max-w-2xl flex-col gap-3"
      aria-busy="true"
      data-testid="deck-detail-skeleton"
    >
      <span className="sr-only">デッキを読み込み中</span>
      <DeckDetailTopBar />

      {/* ヘッダー：スプライト・デッキ名・登録日 */}
      <Card className="w-full">
        <CardHeader className="flex flex-col items-center gap-1.5 px-3 pt-4 pb-3">
          <DeckSpritesSkeleton size={52} />
          <div className="text-xl">
            <PulseBar className="h-5 w-40" />
          </div>
          {isArchived && createdAt ? (
            <div aria-hidden className="flex flex-wrap items-center justify-center gap-2">
              <span className="flex items-center gap-1 text-tiny">
                <LuCalendar className="invisible text-xs" />
                <TextSkeleton>{formatJSTDateWithWeekday(createdAt)} 登録</TextSkeleton>
              </span>
              <ChipSkeleton>
                <Chip size="sm" variant="flat" className="h-5 text-[0.625rem] font-bold">
                  アーカイブ済み
                </Chip>
              </ChipSkeleton>
            </div>
          ) : (
            <div className="text-tiny">
              <PulseBar className="h-2.5 w-36" />
            </div>
          )}
        </CardHeader>
      </Card>

      {/* 操作ボタン4つ。まだ押せないので、文字は見せずに形だけを置く。文字を透明で入れておくのは、
          幅 320px の端末で「新バージョン」が2行に折り返すときも、実物と同じ高さにするため */}
      <div aria-hidden className="grid grid-cols-4 gap-1.5">
        {["記録する", "新バージョン", "編集", "その他"].map((label) => (
          <div
            key={label}
            className="flex flex-col items-center justify-center gap-1 rounded-xl bg-default-100 py-2.5"
          >
            <span className="h-4 w-4 animate-pulse rounded bg-default-200" />
            <span className="relative flex w-full items-center justify-center text-tiny font-medium">
              <span className="invisible">{label}</span>
              <span className="absolute h-2.5 w-12 animate-pulse rounded-full bg-default-200" />
            </span>
          </div>
        ))}
      </div>

      {/* ページのURLをコピー */}
      <div className="flex w-full items-center gap-2.5 rounded-xl bg-default-100 px-3 py-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <LuLink className="text-base" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-tiny font-bold text-default-600">ページのURLをコピー</div>
          <div className="text-[0.625rem]">
            <PulseBar className="h-2 w-4/5" />
          </div>
        </div>
      </div>
      <DeckPageUrlHint />

      <Card className="w-full">
        <CardHeader className="px-3 pt-3 pb-1">
          <span className="font-bold text-medium">対戦成績</span>
        </CardHeader>
        <CardBody className="px-3 pt-1 pb-3">
          <DeckUsageStatSkeleton stat={usage} />
        </CardBody>
      </Card>

      {valueMeterEnabled && <DeckValueMeterSkeleton usage={usage} envWinRate={envWinRate} />}

      {/* きずなの付いていないデッキでは、欄ごと出ない */}
      {kizunaLevel !== null && <DeckKizunaPanelSkeleton level={kizunaLevel} />}

      <Card className="w-full">
        <CardHeader className="px-3 pt-3 pb-1">
          <span className="font-bold text-medium">最新のデッキ</span>
        </CardHeader>
        <CardBody className="px-3 pt-1 pb-3 flex flex-col gap-3">
          {hasDeckCode === false ? (
            <DeckCodeEmptySkeleton isArchived={isArchived ?? false} />
          ) : (
            <>
              <DeckCodeCardSkeleton />
              <div className="rounded-xl bg-default-100 p-2">
                <DeckCardDetailRowSkeleton />
              </div>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

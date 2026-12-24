"use client";

import { Button, Card, CardBody, Skeleton } from "@heroui/react";
import { LuFilePen } from "react-icons/lu";

import TextSkeleton from "@app/components/atoms/TextSkeleton";
import ChoiceButtonGroup from "@app/components/molecules/ChoiceButtonGroup";
import PokemonSpriteSelectButton from "@app/components/molecules/PokemonSpriteSelectButton";
import DeckCandidateRowSkeleton from "@app/components/molecules/Skeleton/DeckCandidateRowSkeleton";
import {
  QuickRecordDetailAccordion,
  QuickRecordFootnote,
  QuickRecordHeading,
  RequiredLabel,
  SELECTED_DECK_BOX_CLASS,
  SpriteSelectNote,
  UsedDeckLabel,
} from "@app/components/organisms/Record/QuickRecordParts";

type Props = {
  // デッキを持っているか。分からなければ、選択済みのデッキがあるときだけ持っているとみなす
  hasDeck?: boolean;
  // 使用デッキが選ばれた状態で開くか(クイックスタートから引き継いだとき)
  selectsDeck?: boolean;
  deckName?: string;
};

const noop = () => {};

/*
 * クイック記録(templates/QuickRecordCreate)の骨格。
 *
 * 中身がデータによらない所(見出し・ラベル・先攻/後攻と勝敗のボタン・詳細・保存ボタン)は実物を置き、
 * 候補の列と入力欄だけを骨格にする。まだ押せないので、全体を inert にする。
 */
export default function QuickRecordSkeleton({
  selectsDeck = false,
  hasDeck = selectsDeck,
  deckName,
}: Props) {
  return (
    <div className="max-w-3xl mx-auto w-full py-3" aria-busy="true">
      <div inert>
        <Card className="shadow-md">
          <CardBody className="px-3 py-4 flex flex-col gap-2">
            <QuickRecordHeading />

            {(hasDeck || selectsDeck) && (
              <div className="flex flex-col gap-2">
                <UsedDeckLabel />
                {selectsDeck && (
                  <div className={SELECTED_DECK_BOX_CLASS}>
                    <div className="flex items-center gap-0 shrink-0">
                      <Skeleton className="w-12 h-12 rounded-lg" />
                      <Skeleton className="w-12 h-12 rounded-lg" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">
                        <TextSkeleton>{deckName || "選択済みのデッキ"}</TextSkeleton>
                      </p>
                      <p className="text-xs text-success-600 font-bold">使用デッキ・選択済み</p>
                    </div>
                  </div>
                )}
                {hasDeck && <DeckCandidateRowSkeleton count={3} />}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <RequiredLabel>相手のデッキ</RequiredLabel>
              <SpriteSelectNote />
              <div className="flex items-center gap-1.5 w-full">
                <PokemonSpriteSelectButton sprite1={null} sprite2={null} onOpen={noop} />
                <Skeleton className="h-10 flex-1 rounded-medium" />
              </div>
              <DeckCandidateRowSkeleton count={4} />
            </div>

            <div className="flex flex-col gap-2">
              <RequiredLabel>先攻 / 後攻</RequiredLabel>
              <ChoiceButtonGroup
                value={null}
                onChange={noop}
                options={[
                  { value: true, label: "先攻" },
                  { value: false, label: "後攻" },
                ]}
              />
            </div>

            <div className="flex flex-col gap-2">
              <RequiredLabel>勝ち / 負け</RequiredLabel>
              <ChoiceButtonGroup
                value={null}
                onChange={noop}
                options={[
                  { value: true, label: "勝ち" },
                  { value: false, label: "負け" },
                ]}
              />
            </div>

            <QuickRecordDetailAccordion />

            <Button
              color="primary"
              size="lg"
              radius="full"
              startContent={<LuFilePen className="w-4 h-4" />}
              className="font-bold shadow-md"
              isDisabled
            >
              この1戦を記録する
            </Button>
            <QuickRecordFootnote />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

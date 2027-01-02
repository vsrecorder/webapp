"use client";

import { useState } from "react";

import { Card, CardBody, CardHeader } from "@heroui/react";
import { LuCalendar, LuLayers, LuTrophy } from "react-icons/lu";

import HScrollRow from "@app/components/atoms/HScrollRow";
import PulseBar from "@app/components/atoms/PulseBar";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import DeckSprites from "@app/components/molecules/DeckSprites";
import TagChips from "@app/components/molecules/TagChips";
import CreateFromVersionButton, {
  CreateFromVersionButtonSkeleton,
} from "@app/components/organisms/Deck/CreateFromVersionButton";
import DeckCardDetailRow, {
  DeckCardDetailRowSkeleton,
} from "@app/components/organisms/Deck/DeckCardDetailRow";
import DeckCardDiff, { DeckCardDiffSkeleton } from "@app/components/organisms/Deck/DeckCardDiff";
import DeckCodeCard from "@app/components/organisms/Deck/DeckCodeCard";
import { DeckVersionRecordStrip } from "@app/components/organisms/Deck/DeckVersionStats";
import DeckCodeCardSkeleton, {
  DeckCodeEmptySkeleton,
} from "@app/components/organisms/Deck/Skeleton/DeckCodeCardSkeleton";

import { getDeckCodeVersionNumber } from "@app/hooks/useDeckCodes";
import { useDeckCodeUsage } from "@app/hooks/useDeckCodeUsage";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import { useTagResolver } from "@app/hooks/useTagResolver";

import { DeckCodeType } from "@app/types/deck_code";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { TagType } from "@app/types/tag";

import { formatJSTDateWithWeekday } from "@app/utils/date";
import { previousDeckCode } from "@app/utils/deckSkeletonHint";
import { resolveVersionSprites, sameSprites } from "@app/utils/deckSprite";
import { pickBestVersionId } from "@app/utils/deckVersionStats";

/*
 * デッキ詳細の「デッキ」のカード。バージョンを選ぶと、そのバージョンの中身に切り替わる。
 *
 * 以前は「最新のデッキ」と「バージョン履歴」の2枚に分かれ、履歴には Ver.・日付・デッキコードだけが
 * 縦に並んでいた。古いバージョンの中身(画像・カード・戦績)はこのページでは見られず、
 * バージョンが増えるほどページが伸びて、下の対戦分析・記録一覧が遠くなっていた。
 * 1枚にまとめ、上の列で選んだバージョンの中身を同じ場所に出す。
 *
 * 選んだバージョンを元に、新しいバージョンをここから作れる。メモ・タグの編集とバージョンの削除は、
 * デッキ一覧から開くバージョン履歴(Modal/DisplayDeckCodes)で行う。
 */

// 戦績の帯(DeckVersionRecordStrip)と同じ高さの場所取り。届いたときに下をずらさないため
function RecordStripPlaceholder() {
  return (
    <div
      aria-hidden
      className="flex items-center gap-3 rounded-xl border border-transparent bg-default-100 px-3 py-2.5"
    >
      <div className="size-9 shrink-0 animate-pulse rounded-full bg-default-200" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-tiny">
          <PulseBar className="h-2.5 w-28" />
        </span>
        <span className="text-small">
          <PulseBar className="h-3 w-20" />
        </span>
      </div>
    </div>
  );
}

// バージョンを選ぶ列の場所取り。何バージョンあるかは、一覧が届くまで分からない
function VersionChipsPlaceholder() {
  return (
    <div aria-hidden className="flex gap-1.5 overflow-hidden">
      {["w-24", "w-16", "w-16"].map((width, index) => (
        <div
          key={index}
          className={`h-8 shrink-0 animate-pulse rounded-full bg-default-200 ${width}`}
        />
      ))}
    </div>
  );
}

// メモと、1つ前のバージョンからの変更の箱。骨格も同じ箱に入れる
const MEMO_BOX_CLASS = "flex flex-col gap-1 rounded-xl bg-default-100 px-3 py-2";
const MEMO_TEXT_CLASS = "whitespace-pre-wrap wrap-break-word text-tiny text-default-600";
const DIFF_BOX_CLASS = "flex flex-col gap-2 rounded-xl border border-default-200 px-3 py-2.5";

function PanelCard({
  count,
  children,
}: {
  // バージョンの件数。分からない・0件のときは出さない
  count?: number | null;
  children: React.ReactNode;
}) {
  return (
    <Card className="w-full">
      <CardHeader className="flex items-center justify-between px-3 pt-3 pb-1">
        <span className="font-bold text-medium">デッキ</span>
        {!!count && (
          <span className="flex items-center gap-1 text-tiny text-default-400">
            <LuLayers className="text-xs" />
            {count}バージョン
          </span>
        )}
      </CardHeader>
      <CardBody className="flex flex-col gap-3 px-3 pt-1 pb-3">{children}</CardBody>
    </Card>
  );
}

type Props = {
  deckId: string;
  // デッキのスプライト。バージョンに設定が無ければ、これで表示されている
  deckSprites: DeckPokemonSpriteType[];
  // 最新バージョン(デッキ本体と一緒に届く)。バージョンの無いデッキは null
  latest: DeckCodeType | null;
  // 全バージョン(新しい順)。届くまでは undefined
  deckcodes: DeckCodeType[] | undefined;
  // バージョンごとの戦績を取るのに使う。セッションの確認中は undefined
  userId: string | undefined;
  isArchived: boolean;
  // 新しいバージョンの作成を始めるときに呼ばれる。base は元にするバージョン(選んでいるもの)で、
  // バージョンの無いデッキに出す「デッキのバージョンを作成しよう」からは付かない。
  // アーカイブ済みのデッキでは作れないので、渡されていても入口を出さない
  onCreateVersion?: (base?: DeckCodeType) => void;
};

export default function DeckVersionPanel({
  deckId,
  deckSprites,
  latest,
  deckcodes,
  userId,
  isArchived,
  onCreateVersion,
}: Props) {
  // 選んだバージョン。選ぶまで(null)と、選んだものが一覧から消えたときは最新を出す
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // 最新が入れ替わったら(ここから新しいバージョンを作ったとき)、選び直して最新を出す。
  // 古いバージョンを元に作ると選択が残り、作ったものが出ないため
  useSyncOnChange({ latestId: latest?.id ?? null }, () => setSelectedId(null));

  const { stat: usageStat, isLoading: usageLoading } = useDeckCodeUsage(userId, deckId);
  const resolveTags = useTagResolver();

  if (!latest?.code) {
    return (
      <PanelCard>
        <DeckCodeCard
          deckcode={latest}
          totalVersionCount={deckcodes?.length ?? null}
          onCreateVersion={isArchived ? undefined : () => onCreateVersion?.()}
          isArchived={isArchived}
        />
      </PanelCard>
    );
  }

  const selected = deckcodes?.find((dc) => dc.id === selectedId) ?? latest;
  // 1つ前(古い側)のバージョン。一覧が届くまでと、最初のバージョンでは無い
  const previous = (deckcodes && previousDeckCode(deckcodes, selected.id)) ?? null;
  const previousNo = previous && deckcodes ? getDeckCodeVersionNumber(deckcodes, previous.id) : null;

  const bestId =
    usageStat && deckcodes
      ? pickBestVersionId(
          usageStat.deck_codes,
          deckcodes.map((dc) => dc.id),
        )
      : null;
  const selectedUsage = usageStat?.deck_codes.find((u) => u.deck_code_id === selected.id);

  // このバージョンのスプライト。デッキのものと違うとき(相棒を入れ替える前のバージョン)だけ出す
  const versionSprites = resolveVersionSprites(deckSprites, selected.pokemon_sprites);
  const showVersionSprites = !sameSprites(deckSprites, versionSprites);

  const tags = resolveTags(selected.tags) ?? [];

  return (
    <PanelCard count={deckcodes?.length}>
      {/* バージョンを選ぶ列。新しい順に左から並べ、多いときは横に送る。
          スクロールバーを出さないので、続きがある側の端に影を重ねて、送れることを伝える。
          1つしか無いデッキでも出す(一覧が届いてから列が現れると、下がずれるため)。
          最新が入れ替わったら作り直し、右へ送ってあった列を先頭(作ったバージョン)へ戻す
          (下の中身も id を key にしているので、重ならないよう接頭辞を付ける) */}
      {deckcodes ? (
        <HScrollRow
          key={`versions-${latest.id}`}
          edgeShadows
          wrapperClassName="-mx-3"
          className="px-3 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] scrollbar-none"
        >
          <div role="group" aria-label="バージョンを選ぶ" className="flex min-w-max gap-1.5">
            {deckcodes.map((dc, index) => {
              const versionNo = deckcodes.length - index;
              const isSelected = dc.id === selected.id;

              return (
                <button
                  key={dc.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(dc.id)}
                  className={`flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-tiny font-bold active:opacity-70 ${
                    isSelected
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-transparent bg-default-100 text-default-600"
                  }`}
                >
                  Ver.{versionNo}
                  {index === 0 && (
                    <span
                      className={`rounded-full px-1.5 text-[0.625rem] leading-4 ${
                        isSelected ? "bg-primary/15" : "bg-default-200 text-default-500"
                      }`}
                    >
                      最新
                    </span>
                  )}
                  {dc.id === bestId && (
                    <LuTrophy role="img" aria-label="最高勝率" className="text-xs" />
                  )}
                </button>
              );
            })}
          </div>
        </HScrollRow>
      ) : (
        <VersionChipsPlaceholder />
      )}

      {/* 選んだバージョンの中身。バージョンごとに作り直し、前のバージョンの画像や差分を残さない */}
      <div key={selected.id} className="flex flex-col gap-3">
        <div className="flex min-h-7 items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-tiny text-default-500">
            <LuCalendar className="text-xs" />
            {formatJSTDateWithWeekday(selected.created_at)} 作成
          </span>
          {showVersionSprites && <DeckSprites sprites={versionSprites} size={28} hideWhenEmpty />}
        </div>

        {/* このバージョンの戦績。取れなかったときは出さない */}
        {usageStat ? (
          <DeckVersionRecordStrip usage={selectedUsage} isBest={selected.id === bestId} />
        ) : (
          (usageLoading || !userId) && <RecordStripPlaceholder />
        )}

        {/* デッキ画像とデッキコード */}
        <DeckCodeCard deckcode={selected} />

        {/* 選んでいるバージョンを元に、新しいバージョンを作る */}
        {!isArchived && onCreateVersion && (
          <CreateFromVersionButton onPress={() => onCreateVersion(selected)} />
        )}

        {selected.memo && (
          <div className={MEMO_BOX_CLASS}>
            <div className="text-tiny font-bold text-default-600">メモ</div>
            <p className={MEMO_TEXT_CLASS}>
              {selected.memo}
            </p>
          </div>
        )}

        {tags.length > 0 && <TagChips tags={selected.tags} />}

        {/* 1つ前のバージョンから入れ替えたカード */}
        {previous?.code && (
          <div className={DIFF_BOX_CLASS}>
            <div className="text-tiny font-bold text-default-600">
              Ver.{previousNo ?? "-"} からの変更
            </div>
            <DeckCardDiff current_code={selected.code} previous_code={previous.code} />
          </div>
        )}

        <div className="rounded-xl bg-default-100 p-2">
          <DeckCardDetailRow code={selected.code} />
        </div>
      </div>
    </PanelCard>
  );
}

/*
 * 「デッキ」のカードの骨格。バージョンのあるデッキでは、最新バージョンを出しているときの形にする。
 * メモ・タグ・差分はバージョンによって有無が変わるので、あると分かっているときだけ置く。
 */
export function DeckVersionPanelSkeleton({
  hasDeckCode,
  isArchived,
  memo,
  tags,
  previousVersionNo,
}: {
  // 最新バージョンにデッキコードがあるか。分からなければ(undefined)、ある形にする
  hasDeckCode?: boolean;
  isArchived: boolean;
  // 最新バージョンのメモ・タグと、1つ前のバージョンの番号。分からなければ、無い形にする
  memo?: string;
  tags?: TagType[];
  previousVersionNo?: number | null;
}) {
  if (hasDeckCode === false) {
    return (
      <PanelCard>
        <DeckCodeEmptySkeleton isArchived={isArchived} />
      </PanelCard>
    );
  }

  return (
    <PanelCard>
      <VersionChipsPlaceholder />
      <div className="flex min-h-7 items-center text-tiny">
        <PulseBar className="h-2.5 w-36" />
      </div>
      <RecordStripPlaceholder />
      <DeckCodeCardSkeleton />
      {!isArchived && <CreateFromVersionButtonSkeleton />}
      {memo && (
        <div className={MEMO_BOX_CLASS}>
          <div className="text-tiny font-bold text-default-600">メモ</div>
          <p aria-hidden className={MEMO_TEXT_CLASS}>
            <TextSkeleton>{memo}</TextSkeleton>
          </p>
        </div>
      )}
      {!!tags?.length && <TagChips tags={tags} skeleton />}
      {!!previousVersionNo && (
        <div className={DIFF_BOX_CLASS}>
          <div className="text-tiny font-bold text-default-600">
            Ver.{previousVersionNo} からの変更
          </div>
          <DeckCardDiffSkeleton />
        </div>
      )}
      <div className="rounded-xl bg-default-100 p-2">
        <DeckCardDetailRowSkeleton />
      </div>
    </PanelCard>
  );
}

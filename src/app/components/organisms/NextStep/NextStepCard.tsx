"use client";

import { useEffect, useRef } from "react";
import { Button, Card, CardBody, useDisclosure } from "@heroui/react";
import { LuArrowUpRight, LuCompass, LuPencilLine, LuScale, LuX } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import ChipSkeleton from "@app/components/atoms/ChipSkeleton";
import TextSkeleton from "@app/components/atoms/TextSkeleton";
import DeckSprites from "@app/components/molecules/DeckSprites";
import DeckSpritesSkeleton from "@app/components/molecules/Skeleton/DeckSpritesSkeleton";
import DisplaySimilarDecksModal from "@app/components/organisms/Deck/Modal/DisplaySimilarDecksModal";

import {
  ACTIVITY_NEXT_STEP_ACTION,
  ACTIVITY_NEXT_STEP_CARD,
  sendDailyActivity,
} from "@app/utils/dailyActivity";
import { NextStepOpponentView, NextStepView } from "@app/utils/nextStepView";

type Action = "opponent_lab" | "compare" | "write_next_try";

const SECTION_LABEL_CLASS = "text-tiny font-bold text-default-500";
const NAME_CLASS = "min-w-0 truncate text-sm font-bold";
// 切れたときの「…」は親の文字色で描かれるので、骨格では消す
const NAME_SKELETON_CLASS = `${NAME_CLASS} text-transparent`;

type LayoutProps = {
  view: NextStepView;
  // 骨格として描く。文・ボタンを見えない形で敷くので、実体とまったく同じ大きさになる
  skeleton?: boolean;
  onDismiss?: () => void;
  onOpenLab?: () => void;
  onCompare?: () => void;
  onWriteNextTry?: (matchId: string) => void;
};

// 中央に置くボタン(h-8)。骨格では見えない形で敷き、押せないようにする
function ActionButton({
  skeleton,
  ...props
}: { skeleton: boolean } & React.ComponentProps<typeof Button>) {
  const button = (
    <Button
      size="sm"
      color="primary"
      radius="full"
      className="font-bold"
      isDisabled={skeleton}
      {...props}
    />
  );

  return skeleton ? <ChipSkeleton>{button}</ChipSkeleton> : button;
}

// 入賞デッキへの入口。バトラボ(別サイト)なので別タブで開く。記録の画面は残す
const LAB_LINK_CLASS =
  "relative flex h-8 shrink-0 items-center gap-0.5 rounded-full bg-primary/20 px-3 text-xs font-bold text-primary-600 after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-[''] active:opacity-70";

function OpponentRow({
  opponent,
  skeleton,
  onOpenLab,
}: {
  opponent: NextStepOpponentView;
  skeleton: boolean;
  onOpenLab?: () => void;
}) {
  const name = opponent.name || "相手のデッキ";
  const labLabel = (
    <>
      入賞デッキ
      <LuArrowUpRight className="h-3.5 w-3.5" />
    </>
  );

  return (
    // 幅 320px ではデッキ名の幅が足りないので、リンクを下の段(右寄せ)へ送る
    <li className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1">
      {/* 対戦結果の一覧と同じく、付けていない枠は unknown で幅を揃える */}
      {skeleton ? (
        <DeckSpritesSkeleton size={40} />
      ) : (
        <DeckSprites sprites={opponent.sprites} size={40} />
      )}
      <div className="flex min-w-[6rem] flex-1 flex-col gap-0.5">
        <span className={skeleton ? NAME_SKELETON_CLASS : NAME_CLASS}>
          {skeleton ? <TextSkeleton>{name}</TextSkeleton> : name}
        </span>
        {opponent.env && (
          <span className="text-tiny leading-snug text-default-500">
            {[opponent.env.rank, opponent.env.usage].map((text) => (
              <span key={text} className="inline-block whitespace-nowrap">
                {skeleton ? <TextSkeleton>{text}</TextSkeleton> : text}
              </span>
            ))}
          </span>
        )}
      </div>
      {opponent.labUrl &&
        (skeleton ? (
          <ChipSkeleton>
            <span className={LAB_LINK_CLASS}>{labLabel}</span>
          </ChipSkeleton>
        ) : (
          <a
            href={opponent.labUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpenLab}
            className={LAB_LINK_CLASS}
          >
            {labLabel}
          </a>
        ))}
    </li>
  );
}

/*
 * カードの見た目。実体(NextStepCard)と、記録詳細の骨格(NextStepCardSkeleton)で共有する。
 * 見出しと決まった文は骨格でも本物を出し、記録によって変わる所だけを棒にする。
 */
function NextStepCardLayout({
  view,
  skeleton = false,
  onDismiss,
  onOpenLab,
  onCompare,
  onWriteNextTry,
}: LayoutProps) {
  const { opponents, deck, nextTry, lastLostMatchId } = view;

  return (
    <Card shadow="sm" className="w-full border-2 border-primary/40">
      <CardBody className="flex flex-col gap-3 p-4">
        <div className="flex h-6 items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
            <LuCompass className="h-3.5 w-3.5" />
            次に向けて
          </span>
          {!skeleton && (
            <Button
              isIconOnly
              size="sm"
              variant="light"
              radius="full"
              aria-label="この案内を閉じる"
              className="-mr-2 shrink-0"
              onPress={onDismiss}
            >
              <LuX className="text-medium text-default-400" />
            </Button>
          )}
        </div>

        {opponents.length > 0 && (
          <section className="flex flex-col gap-2" aria-label="負けた相手のデッキ">
            <span className={SECTION_LABEL_CLASS}>負けた相手のデッキ</span>
            <ul className="flex flex-col gap-2">
              {opponents.map((opponent) => (
                <OpponentRow
                  key={opponent.key}
                  opponent={opponent}
                  skeleton={skeleton}
                  onOpenLab={onOpenLab}
                />
              ))}
            </ul>
          </section>
        )}

        {deck?.code && (
          <section
            className="flex flex-col gap-2 border-t border-default-100 pt-3"
            aria-label="自分のデッキ"
          >
            <span className={SECTION_LABEL_CLASS}>自分のデッキ</span>
            <div className="flex items-center gap-2.5">
              {skeleton ? (
                <DeckSpritesSkeleton size={40} />
              ) : (
                <DeckSprites sprites={deck.pokemon_sprites} size={40} />
              )}
              <span className={`flex-1 ${skeleton ? NAME_SKELETON_CLASS : NAME_CLASS}`}>
                {skeleton ? <TextSkeleton>{deck.name}</TextSkeleton> : deck.name}
              </span>
            </div>
            {/* 横に並べるとデッキ名が数文字で切れるので、ボタンは下の段で中央に置く */}
            <div className="flex justify-center">
              <ActionButton
                skeleton={skeleton}
                variant="flat"
                startContent={<LuScale className="h-3.5 w-3.5" />}
                onPress={onCompare}
              >
                入賞デッキと比べる
              </ActionButton>
            </div>
          </section>
        )}

        <section
          className="flex flex-col gap-2 border-t border-default-100 pt-3"
          aria-label="次に試すこと"
        >
          <span className={SECTION_LABEL_CLASS}>次に試すこと</span>
          {nextTry !== null ? (
            <div className="flex flex-col gap-0.5">
              <span className="whitespace-pre-wrap break-words text-sm leading-snug">
                {skeleton ? <TextSkeleton>{nextTry}</TextSkeleton> : nextTry}
              </span>
              <span className="text-tiny text-default-500">
                {deck ? "同じデッキで次に記録するときに表示します" : "対戦メモに残しました"}
              </span>
            </div>
          ) : (
            lastLostMatchId !== null && (
              <div className="flex flex-col items-center gap-2">
                <span className="self-start text-xs leading-snug text-default-500">
                  {deck
                    ? "書いておくと、同じデッキで次に記録するときに表示します。"
                    : "対戦メモに書いておくと、あとから見返せます。"}
                </span>
                <ActionButton
                  skeleton={skeleton}
                  startContent={<LuPencilLine className="h-4 w-4" />}
                  onPress={() => onWriteNextTry?.(lastLostMatchId)}
                >
                  次に試すことを書く
                </ActionButton>
              </div>
            )
          )}
        </section>
      </CardBody>
    </Card>
  );
}

// 記録詳細の骨格に置く形。表示の計測は送らない
export function NextStepCardSkeleton({ view }: { view: NextStepView }) {
  return (
    <div aria-hidden data-testid="next-step-card-skeleton">
      <NextStepCardLayout view={view} skeleton />
    </div>
  );
}

type Props = {
  view: NextStepView;
  // 「次に試すことを書く」。その対戦の編集を、メモに「次に試すこと：」の行を用意して開く
  onWriteNextTry: (matchId: string) => void;
  onDismiss: () => void;
};

/*
 * 勝ち越せなかった記録に出す「次に向けて」(SECOND_WEEK_PLAN.md §6.5 案8)。
 *
 * 負けを「次に何を試すか」へつなげる入口を1枚にまとめる。
 *   ① 負けた相手のデッキ … 環境でどれくらい使われているかと、入賞デッキ(バトラボ)への入口
 *   ② 自分のデッキ       … 似ている入賞デッキとの違い(デッキ詳細と同じシート)
 *   ③ 次に試すこと       … 対戦メモに「次に試すこと：」を書く入口。同じデッキの次の記録で見返せる
 * 出せる段だけを出す(スプライトも名前も無い相手・デッキコードの無いデッキは省く)。
 *
 * 出す・出さないの判定は呼び出し側(RecordNextStepCard)が済ませてあり、ここは
 * 「出すと決まったとき」だけ描画される。見出しにも本文にも「負け越し」とは書かない。
 */
export default function NextStepCard({ view, onWriteNextTry, onDismiss }: Props) {
  const {
    isOpen: isOpenForSimilarDecks,
    onOpen: onOpenForSimilarDecks,
    onOpenChange: onOpenChangeForSimilarDecks,
    onClose: onCloseForSimilarDecks,
  } = useDisclosure();

  const { opponents, deck, nextTry } = view;

  const gaParams = {
    opponents: opponents.length,
    lab_linked: opponents.filter((opponent) => opponent.labUrl !== null).length,
    has_deck_code: !!deck?.code,
    has_next_try: nextTry !== null,
  };
  // 表示の計測は1回だけ。gaParams は描画ごとに作り直されるので、初回の値を控えて使う
  const gaParamsRef = useRef(gaParams);

  useEffect(() => {
    sendGAEvent("event", "next_step_card_impression", gaParamsRef.current);
    void sendDailyActivity([ACTIVITY_NEXT_STEP_CARD]);
  }, []);

  function trackAction(action: Action) {
    sendGAEvent("event", "next_step_card_action", { ...gaParams, action });
    void sendDailyActivity([ACTIVITY_NEXT_STEP_ACTION]);
  }

  function handleDismiss() {
    sendGAEvent("event", "next_step_card_dismiss", gaParams);
    onDismiss();
  }

  return (
    <>
      <NextStepCardLayout
        view={view}
        onDismiss={handleDismiss}
        onOpenLab={() => trackAction("opponent_lab")}
        onCompare={() => {
          trackAction("compare");
          onOpenForSimilarDecks();
        }}
        onWriteNextTry={(matchId) => {
          trackAction("write_next_try");
          onWriteNextTry(matchId);
        }}
      />

      {deck?.code && (
        <DisplaySimilarDecksModal
          code={deck.code}
          isOpen={isOpenForSimilarDecks}
          onOpenChange={onOpenChangeForSimilarDecks}
          onClose={onCloseForSimilarDecks}
        />
      )}
    </>
  );
}

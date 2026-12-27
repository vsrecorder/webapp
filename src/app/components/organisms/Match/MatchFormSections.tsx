"use client";

import { type Dispatch, type SetStateAction, memo, useLayoutEffect, useRef, useState } from "react";

import { CheckboxGroup, Checkbox } from "@heroui/checkbox";
import { Card, CardBody, CardHeader, Input, Skeleton } from "@heroui/react";

import HScrollRow from "@app/components/atoms/HScrollRow";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import ChoiceButtonGroup from "@app/components/molecules/ChoiceButtonGroup";
import PokemonSpriteSelectButton from "@app/components/molecules/PokemonSpriteSelectButton";
import PrizeCardsStepper from "@app/components/molecules/PrizeCardsStepper";
import BO3GamesInput from "@app/components/organisms/Match/BO3GamesInput";
import MatchIgnoreStatsOption from "@app/components/organisms/Match/MatchIgnoreStatsOption";
import TagSelectorAccordion from "@app/components/organisms/Tag/TagSelectorAccordion";

import type { PokemonSpriteType } from "@app/types/pokemon_sprite";
import type { GameInput } from "@app/utils/bo3";
import { scrollToTopAfterKeyboard } from "@app/utils/keyboard";
import type { DeckHistory } from "@app/utils/opponentDeckCandidates";
import { MAX_OPPONENTS_DECK_INFO_LENGTH } from "@app/utils/textLength";

function CardDeckName({ text }: { text: string }) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const [shouldMarquee, setShouldMarquee] = useState(false);

  // テキスト変更時はマーキー状態をリセット(前回の文字列を控えておき、描画中に戻す)
  const [prevText, setPrevText] = useState(text);
  if (prevText !== text) {
    setPrevText(text);
    setShouldMarquee(false);
  }

  // 非マーキー時にオーバーフローを検出（レンダー後に毎回確認）
  useLayoutEffect(() => {
    if (shouldMarquee) return;
    const el = spanRef.current;
    if (el) {
      setShouldMarquee(el.scrollWidth > el.clientWidth);
    }
  }, [shouldMarquee]);

  return (
    <div className="w-full overflow-hidden flex items-center">
      {shouldMarquee ? (
        <span className="text-[0.625rem] leading-snug whitespace-nowrap inline-block animate-marquee-card">
          {text}&nbsp;&nbsp;&nbsp;{text}&nbsp;&nbsp;&nbsp;
        </span>
      ) : (
        <span
          ref={spanRef}
          className="text-[0.625rem] leading-snug whitespace-nowrap flex-1 min-w-0 text-center"
        >
          {text}
        </span>
      )}
    </div>
  );
}

/*
 * 対戦の入力フォームの区画(予選/本戦・相手のデッキ・勝敗まわり)。対戦の追加と編集のモーダルで共通。
 *
 * どれも memo で包み、自分の入力に関わる値が変わったときだけ描き直す。
 * 以前はフォーム全体を1つの関数の中で描いていたので、対戦メモを1文字打つ・候補を1つ選ぶといった
 * 操作のたびに、関係の無い区画(HeroUI の Card・Checkbox・Button などが合わせて数十個)まで
 * 全部描き直していた。本番ビルド・CPU 4 倍絞りの実測(2026-12-28)で、対戦メモの1打鍵が 90〜140ms、
 * 相手のデッキの候補のタップが 160〜240ms かかっていた(Search Console の「INP 200ms 超」の一因)。
 *
 * 渡すものは、値・useState の更新関数・useMemo / useCallback で固定したものに限る
 * (描画のたびに作り直す関数や配列を渡すと、memo が効かず毎回描き直しになる)。
 */

// 全タブ共通の下の欄。渡すのは値と useState の更新関数だけなので、memo で包めばほかの入力では描き直さない
export const MemoTagSelectorAccordion = memo(TagSelectorAccordion);
export const MemoMatchIgnoreStatsOption = memo(MatchIgnoreStatsOption);

type StageCardProps = {
  // チェックボックスの name(追加と編集で分ける)
  name: string;
  qualifyingRoundFlg: boolean;
  finalTournamentFlg: boolean;
  isValidedFlg: boolean;
  setQualifyingRoundFlg: Dispatch<SetStateAction<boolean>>;
  setFinalTournamentFlg: Dispatch<SetStateAction<boolean>>;
};

export const StageCard = memo(function StageCard({
  name,
  qualifyingRoundFlg,
  finalTournamentFlg,
  isValidedFlg,
  setQualifyingRoundFlg,
  setFinalTournamentFlg,
}: StageCardProps) {
  return (
    <Card shadow="md" className="w-full">
      <CardHeader className="pb-0 text-tiny">予選/本戦</CardHeader>
      <CardBody className="overflow-visible">
        <CheckboxGroup
          size="md"
          label=""
          isInvalid={!isValidedFlg}
          errorMessage="予選と本戦は同時に選択できません"
          orientation="horizontal"
          // 選択状態はグループの value で持たせる。グループの中では各 Checkbox の isSelected は
          // 無視され、グループの内部状態だけで表示が決まる。そのままだと、開いたときに
          // 最後の対戦から選んだ予選/本戦(やリセット)が画面に出ない
          value={[
            ...(qualifyingRoundFlg ? ["qualifying_round"] : []),
            ...(finalTournamentFlg ? ["final_tournament"] : []),
          ]}
          onValueChange={(values) => {
            setQualifyingRoundFlg(values.includes("qualifying_round"));
            setFinalTournamentFlg(values.includes("final_tournament"));
          }}
          classNames={{
            base: "w-full",
            // 2枚のカードを等幅で並べ、タップ領域を広く取る
            wrapper: "grid grid-cols-2 gap-2 w-full",
          }}
        >
          <Checkbox
            name={name}
            value="qualifying_round"
            color="warning"
            classNames={{
              // チェックマークは表示せず、カード全体の枠線・背景で選択状態を示す
              wrapper: "hidden",
              base: "inline-flex max-w-full w-full m-0 items-center justify-center cursor-pointer rounded-xl gap-0 p-3 border-2 border-default-200 bg-default-50 data-[selected=true]:border-warning data-[selected=true]:bg-warning/10",
              label: "text-sm font-bold text-center",
            }}
          >
            🎯 予選
          </Checkbox>
          <Checkbox
            name={name}
            value="final_tournament"
            color="warning"
            classNames={{
              wrapper: "hidden",
              base: "inline-flex max-w-full w-full m-0 items-center justify-center cursor-pointer rounded-xl gap-0 p-3 border-2 border-default-200 bg-default-50 data-[selected=true]:border-warning data-[selected=true]:bg-warning/10",
              label: "text-sm font-bold text-center",
            }}
          >
            🏆 本戦
          </Checkbox>
        </CheckboxGroup>
      </CardBody>
    </Card>
  );
});

type OpponentDeckCardProps = {
  opponentsDeckInfo: string;
  setOpponentsDeckInfo: Dispatch<SetStateAction<string>>;
  pokemonSprite1: PokemonSpriteType | null;
  pokemonSprite2: PokemonSpriteType | null;
  setPokemonSprite1: Dispatch<SetStateAction<PokemonSpriteType | null>>;
  setPokemonSprite2: Dispatch<SetStateAction<PokemonSpriteType | null>>;
  setActivePokemonSpriteSlot: Dispatch<SetStateAction<1 | 2>>;
  onOpenForPokemonSpriteModal: () => void;
  isDisabled: boolean;
  isDefaultVictory: boolean;
  isDefaultDefeat: boolean;
  isOpponentsDeckInfoTooLong: boolean;
  activeCandidates: DeckHistory[];
  filteredHistories: DeckHistory[];
  isCandidatesLoading: boolean;
};

export const OpponentDeckCard = memo(function OpponentDeckCard({
  opponentsDeckInfo,
  setOpponentsDeckInfo,
  pokemonSprite1,
  pokemonSprite2,
  setPokemonSprite1,
  setPokemonSprite2,
  setActivePokemonSpriteSlot,
  onOpenForPokemonSpriteModal,
  isDisabled,
  isDefaultVictory,
  isDefaultDefeat,
  isOpponentsDeckInfoTooLong,
  activeCandidates,
  filteredHistories,
  isCandidatesLoading,
}: OpponentDeckCardProps) {
  return (
    <Card data-opponents-deck-field shadow="md" className="w-full">
      <CardHeader className="pb-0 flex flex-col items-start text-tiny">
        {/* 以降のカード見出しは、単一のフォーム部品ではなく入力群・ボタン群全体の
            見出しなので <label> は使わない(紐付け先の無い <label> はブラウザに
            不正な関連付けとして警告される) */}
        <span className="flex items-center gap-1">
          <span>相手のデッキ</span>
          <span className="text-sm text-red-500">*</span>
        </span>
        {/* アイコン枠がタップできることに気づかれにくいため、常に案内を出す */}
        <span className="text-default-400">
          アイコン枠をタップするとポケモンを選べます（任意）
        </span>
      </CardHeader>
      <CardBody className="overflow-visible flex flex-col gap-3">
        {/* スプライト + デッキ名入力 */}
        <div className="flex items-center gap-1.5 w-full">
          <PokemonSpriteSelectButton
            sprite1={pokemonSprite1}
            sprite2={pokemonSprite2}
            isDisabled={isDefaultVictory || isDefaultDefeat}
            onOpen={(slot) => {
              setActivePokemonSpriteSlot(slot);
              onOpenForPokemonSpriteModal();
            }}
          />

          <Input
            isDisabled={isDisabled}
            size="md"
            radius="md"
            type="text"
            label=""
            labelPlacement="outside"
            placeholder={"例）" + (activeCandidates[0]?.deckInfo ?? "相手のデッキ")}
            value={opponentsDeckInfo}
            onChange={(e) => setOpponentsDeckInfo(e.target.value)}
            // Android のキーボードで隠れないよう、カードごと可視領域の上端へ
            // 引き上げる(下に出る履歴候補まで見せるため、入力欄単体ではなくカード基準)
            onFocus={(e) =>
              scrollToTopAfterKeyboard(
                e.currentTarget.closest("[data-opponents-deck-field]"),
              )
            }
            isInvalid={isOpponentsDeckInfoTooLong}
            errorMessage={`${MAX_OPPONENTS_DECK_INFO_LENGTH}文字以内で入力してください`}
          />
        </div>

        {/* 履歴候補 - 横スクロールカード（入力欄の下に自動表示） */}
        {isCandidatesLoading ? (
          <HScrollRow className="flex gap-2 py-2">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="shrink-0 w-24 rounded-xl border-2 border-default-200 bg-default-50 py-2 px-2 flex flex-col items-center gap-1"
              >
                <Skeleton className="w-full h-9 rounded-lg" />
                <Skeleton className="w-full h-3 rounded-md" />
              </div>
            ))}
          </HScrollRow>
        ) : activeCandidates.length > 0 ? (
          <HScrollRow className="flex gap-2 py-2">
            {filteredHistories.length > 0 ? (
              filteredHistories.map((history, index) => {
                const isSelected =
                  opponentsDeckInfo === history.deckInfo &&
                  pokemonSprite1?.id === (history.sprite1?.id ?? undefined) &&
                  pokemonSprite2?.id === (history.sprite2?.id ?? undefined);
                return (
                  <button
                    key={index}
                    disabled={isDisabled}
                    className={`shrink-0 flex flex-col items-center gap-1 py-2 px-2 rounded-xl border-2 w-24 transition-colors ${
                      isDisabled
                        ? "opacity-40 cursor-not-allowed border-default-200 bg-default-50"
                        : isSelected
                          ? "border-primary bg-primary/10"
                          : "border-default-200 bg-default-50 active:bg-default-100"
                    }`}
                    onClick={() => {
                      if (isDisabled) return;
                      if (isSelected) {
                        setOpponentsDeckInfo("");
                        setPokemonSprite1(null);
                        setPokemonSprite2(null);
                      } else {
                        setOpponentsDeckInfo(history.deckInfo);
                        setPokemonSprite1(history.sprite1);
                        setPokemonSprite2(history.sprite2);
                      }
                    }}
                  >
                    <div className="flex items-end justify-center w-full h-9">
                      <PokemonSprite id={history.sprite1?.id} size={36} />
                      <PokemonSprite id={history.sprite2?.id} size={36} />
                    </div>
                    <CardDeckName text={history.deckInfo} />
                  </button>
                );
              })
            ) : (
              <div className="shrink-0 flex flex-col items-center gap-1 py-2 px-2 rounded-xl border-2 w-24 border-default-200 bg-default-50 opacity-40">
                <div className="flex items-end justify-center w-full h-9">
                  <PokemonSprite size={36} />
                  <PokemonSprite size={36} />
                </div>
                <span className="text-[0.625rem] leading-snug w-full text-center whitespace-nowrap">
                  候補なし
                </span>
              </div>
            )}
          </HScrollRow>
        ) : null}
      </CardBody>
    </Card>
  );
});

type ResultCardsProps = {
  // BO3 のゲームごとの入力にするか(false なら 1 ゲームぶんの先攻/勝敗/サイド)
  isBO3: boolean;
  // チームの勝敗の欄を出すか
  showGroupMatch: boolean;
  bo3Games: GameInput[];
  updateBO3Game: (index: number, patch: Partial<GameInput>) => void;
  isDisabled: boolean;
  isGoFirst: string;
  setIsGoFirst: Dispatch<SetStateAction<string>>;
  isVictory: string;
  setIsVictory: Dispatch<SetStateAction<string>>;
  yourPrizeCards: number;
  opponentsPrizeCards: number;
  setYourPrizeCards: Dispatch<SetStateAction<number>>;
  setOpponentsPrizeCards: Dispatch<SetStateAction<number>>;
  isGroupMatchVictory: string;
  setIsGroupMatchVictory: Dispatch<SetStateAction<string>>;
};

export const ResultCards = memo(function ResultCards({
  isBO3,
  showGroupMatch,
  bo3Games,
  updateBO3Game,
  isDisabled,
  isGoFirst,
  setIsGoFirst,
  isVictory,
  setIsVictory,
  yourPrizeCards,
  opponentsPrizeCards,
  setYourPrizeCards,
  setOpponentsPrizeCards,
  isGroupMatchVictory,
  setIsGroupMatchVictory,
}: ResultCardsProps) {
  // 親の並び(flex flex-col gap-2)の子としてそのまま並ぶよう、包まずに返す
  return (
    <>
      {isBO3 ? (
        <BO3GamesInput
          games={bo3Games}
          onChange={updateBO3Game}
          isDisabled={isDisabled}
        />
      ) : (
        <>
          <div className="flex items-center gap-6">
            <Card shadow="md" className="w-full">
              <CardHeader className="pb-0 text-tiny">
                <span className="flex items-center gap-1">
                  先攻/後攻
                  <span className="text-red-500 text-sm">*</span>
                </span>
              </CardHeader>
              <CardBody className="overflow-visible">
                <ChoiceButtonGroup
                  value={isGoFirst}
                  onChange={setIsGoFirst}
                  isDisabled={isDisabled}
                  options={[
                    { value: "1", label: "先攻", color: "secondary" },
                    { value: "0", label: "後攻", color: "secondary" },
                  ]}
                />
              </CardBody>
            </Card>

            <Card shadow="md" className="w-full">
              <CardHeader className="pb-0 text-tiny">
                <span className="flex items-center gap-1">
                  {showGroupMatch ? "自分の勝敗" : "勝ち/負け"}
                  <span className="text-red-500 text-sm">*</span>
                </span>
              </CardHeader>
              <CardBody className="overflow-visible">
                <ChoiceButtonGroup
                  value={isVictory}
                  onChange={setIsVictory}
                  isDisabled={isDisabled}
                  options={[
                    { value: "1", label: "勝ち", color: "success" },
                    { value: "0", label: "負け", color: "danger" },
                  ]}
                />
              </CardBody>
            </Card>
          </div>

          <Card shadow="md" className="w-full">
            <CardHeader className="pb-0 text-tiny">
              サイド（取ったサイドの枚数）
            </CardHeader>
            <CardBody className="overflow-visible">
              <PrizeCardsStepper
                yourPrizeCards={yourPrizeCards}
                opponentsPrizeCards={opponentsPrizeCards}
                onYourChange={setYourPrizeCards}
                onOpponentsChange={setOpponentsPrizeCards}
                isDisabled={isDisabled}
              />
            </CardBody>
          </Card>
        </>
      )}

      {showGroupMatch && (
        <Card shadow="md" className="w-full">
          <CardHeader className="pb-0 text-tiny">
            <span className="flex items-center gap-1">
              チームの勝敗
              <span className="text-red-500 text-sm">*</span>
            </span>
          </CardHeader>
          <CardBody className="overflow-visible">
            <ChoiceButtonGroup
              value={isGroupMatchVictory}
              onChange={setIsGroupMatchVictory}
              isDisabled={isDisabled}
              options={[
                { value: "1", label: "勝ち", color: "success" },
                { value: "0", label: "負け", color: "danger" },
              ]}
            />
          </CardBody>
        </Card>
      )}
    </>
  );
});

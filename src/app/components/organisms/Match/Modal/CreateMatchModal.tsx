"use client";

import { memo, useCallback, useState, useRef, useMemo, useEffect, useLayoutEffect } from "react";
import { SetStateAction, Dispatch } from "react";

import useSWR from "swr";

import {
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
} from "@heroui/react";
import { Button } from "@heroui/react";
import { Switch } from "@heroui/react";
import { Input } from "@heroui/react";
import { addToast, closeToast } from "@heroui/react";

import { Tabs, Tab } from "@heroui/react";
import { CheckboxGroup, Checkbox } from "@heroui/checkbox";
import { Textarea } from "@heroui/react";

import { Card, CardHeader, CardBody } from "@heroui/react";
import { Skeleton } from "@heroui/react";

import { Modal } from "@app/components/atoms/AppModal";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import HScrollRow from "@app/components/atoms/HScrollRow";
import ChoiceButtonGroup from "@app/components/molecules/ChoiceButtonGroup";
import MatchMemoChips from "@app/components/molecules/MatchMemoChips";
import { MATCH_MEMO_MIN_ROWS, MATCH_MEMO_PLACEHOLDER } from "@app/utils/matchMemoTemplate";
import PokemonSpriteSelectButton from "@app/components/molecules/PokemonSpriteSelectButton";
import PrizeCardsStepper from "@app/components/molecules/PrizeCardsStepper";
import PokemonSpriteModal from "@app/components/organisms/Match/Modal/PokemonSpriteModal";
import TagSelectorAccordion from "@app/components/organisms/Tag/TagSelectorAccordion";
import MatchIgnoreStatsOption from "@app/components/organisms/Match/MatchIgnoreStatsOption";
import BO3GamesInput from "@app/components/organisms/Match/BO3GamesInput";
import {
  latestMatchStage,
  type MatchStage,
} from "@app/components/organisms/Match/latestMatchStage";
import EnvironmentReturnModal from "@app/components/organisms/Record/Modal/EnvironmentReturnModal";

import { RecordGetByIdResponseType } from "@app/types/record";
import { MatchGetResponseType } from "@app/types/match";
import { MatchCreateRequestType, MatchCreateResponseType } from "@app/types/match";
import { GameRequestType } from "@app/types/game";
import { PokemonSpriteType, MatchPokemonSpriteType } from "@app/types/pokemon_sprite";
import { triggerNotificationsRefresh } from "@app/utils/notificationEvents";
import { fetchOpponentMatchup, OpponentMatchup } from "@app/utils/deckMatchup";

import { useFittedTabList } from "@app/hooks/useFittedTabList";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";
import {
  scrollIntoViewAfterKeyboard,
  scrollToTopAfterKeyboard,
} from "@app/utils/keyboard";
import {
  DeckHistory,
  MAX_OPPONENT_DECK_CANDIDATES,
  fetchOpponentDeckCandidates,
  toDeckHistories,
} from "@app/utils/opponentDeckCandidates";
import { matchesNameOrSprites } from "@app/utils/searchText";
import { usePokemonSpriteNames } from "@app/hooks/usePokemonSpriteNames";
import { OpponentDeckCandidatesGetResponseType } from "@app/types/opponent_deck_candidate";
import { isIOS } from "@app/utils/platform";
import { useClientValue } from "@app/hooks/useClientValue";
import { closingPassthroughClassNames } from "@app/utils/modal";
import { refreshKizuna } from "@app/utils/kizunaClient";
import { MAX_OPPONENTS_DECK_INFO_LENGTH, exceedsTextLength } from "@app/utils/textLength";
import {
  GameInput,
  newGameInputs,
  submittedGames,
  bo3VictoryFlg,
  bo3DrawFlg,
  isBO3GamesFilled,
} from "@app/utils/bo3";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";
import {
  type MatchFormValues,
  emptyMatchForm,
  readMatchDraft,
  removeMatchDraft,
  saveMatchDraft,
} from "@app/utils/matchDraft";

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
 * 入力フォームの区画(予選/本戦・相手のデッキ・勝敗まわり)。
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
const MemoTagSelectorAccordion = memo(TagSelectorAccordion);
const MemoMatchIgnoreStatsOption = memo(MatchIgnoreStatsOption);

type StageCardProps = {
  qualifyingRoundFlg: boolean;
  finalTournamentFlg: boolean;
  isValidedFlg: boolean;
  setQualifyingRoundFlg: Dispatch<SetStateAction<boolean>>;
  setFinalTournamentFlg: Dispatch<SetStateAction<boolean>>;
};

const StageCard = memo(function StageCard({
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
            name="create-match-round-type"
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
            name="create-match-round-type"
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

const OpponentDeckCard = memo(function OpponentDeckCard({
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

const ResultCards = memo(function ResultCards({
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

type Props = {
  record: RecordGetByIdResponseType | null;
  // この記録の対戦一覧。開いたときの「予選/本戦」の初期値を、最後に追加した対戦から決めるのに使う
  matches: MatchGetResponseType[] | null;
  setMatches: Dispatch<SetStateAction<MatchGetResponseType[] | null>>;
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
};

export default function CreateMatchModal({
  record,
  matches,
  setMatches,
  isOpen,
  onOpenChange,
  onClose,
}: Props) {
  // 選択中のタブ（"bo1" / "bo3" / "team"）。
  // "bo3" はBO3(2本先取)、"team" はチーム戦として登録する（BO3とチーム戦は排他）
  const [selectedTab, setSelectedTab] = useState("bo1");
  // タブの列は、収まっている間だけスクロールの箱でなくす(はみ出す幅の端末では横に送れるようにする)
  const { tabListRef, tabListFitClass } = useFittedTabList();

  // BO3の各ゲームの入力値（最大3ゲーム）
  const [bo3Games, setBo3Games] = useState<GameInput[]>(newGameInputs());

  // BO3の指定インデックスのゲームを部分更新する
  // 区画(ResultCards)へ渡すので、描画をまたいで同じ関数にする
  const updateBO3Game = useCallback((index: number, patch: Partial<GameInput>) => {
    setBo3Games((prev) =>
      prev.map((game, i) => (i === index ? { ...game, ...patch } : game)),
    );
  }, []);

  const [qualifyingRoundFlg, setQualifyingRoundFlg] = useState(false);
  const [finalTournamentFlg, setFinalTournamentFlg] = useState(false);

  const [opponentsDeckInfo, setOpponentsDeckInfo] = useState<string>("");

  // 上限を超えたままではAPIが400を返すため、作成ボタンを押せないようにする
  const isOpponentsDeckInfoTooLong = exceedsTextLength(
    opponentsDeckInfo,
    MAX_OPPONENTS_DECK_INFO_LENGTH,
  );

  const [isGoFirst, setIsGoFirst] = useState("-1");
  const [isVictory, setIsVictory] = useState("-1");
  // チーム戦におけるチームの勝敗（group_match_victory_flg）
  const [isGroupMatchVictory, setIsGroupMatchVictory] = useState("-1");

  const [isDefaultVictory, setIsDefaultVictory] = useState(false);
  const [isDefaultDefeat, setIsDefaultDefeat] = useState(false);

  const [yourPrizeCards, setYourPrizeCards] = useState(0);
  const [opponentsPrizeCards, setOpponentsPrizeCards] = useState(0);

  const [memo, setMemo] = useState("");
  const memoRef = useRef<HTMLTextAreaElement>(null);
  const [tagIds, setTagIds] = useState<string[]>([]);
  // この対戦を戦績集計から外すか。続けて追加するときも1戦ごとに選び直す(resetForm で戻す)
  const [ignoreStatsFlg, setIgnoreStatsFlg] = useState(false);
  // タグ管理中は「作成」やモーダルのクローズを無効化する
  const [isTagManaging, setIsTagManaging] = useState<boolean>(false);

  const [isDisabled, setIsDisabled] = useState(false);
  // 直前の描画での不戦勝/不戦敗。切り替わったときに、相手情報・勝敗を整えるのに使う(下)
  const [prevDefault, setPrevDefault] = useState({ isDefaultVictory, isDefaultDefeat });

  // 登録APIの実行中かどうか。実行中は登録ボタンを無効化し、Esc・ドラッグでも閉じられないようにする。
  // isDisabled は「不戦勝/不戦敗の選択中(相手情報の入力欄を無効化)」の意味であり、実行中フラグではない。
  const [isSubmitting, setIsSubmitting] = useState(false);
  // 連打対策の最終防衛線。state の再レンダーを待たずに同期的に多重実行を弾く
  const submittingRef = useRef(false);

  // 施策E-1: 対戦追加の完了後に、現在の対戦環境での使用デッキ対この相手の勝率を重ねて出す。
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnData, setReturnData] = useState<{
    opponentName: string;
    opponentSprites: MatchPokemonSpriteType[];
    matchup: OpponentMatchup; // 今の1戦を含む通算
    victory: boolean;
    draw: boolean;
  } | null>(null);

  // フッター下部の余白をOS別に切り替えるための判定。
  // navigator参照のためSSRとのハイドレーション不整合を避け、ハイドレーション後に確定させる。
  const isIOSDevice = useClientValue(isIOS, false);

  const [pokemonSprite1, setPokemonSprite1] = useState<PokemonSpriteType | null>(null);
  const [pokemonSprite2, setPokemonSprite2] = useState<PokemonSpriteType | null>(null);

  // モーダルが開いているときだけ相手のデッキ候補を取得する。
  // 自身の履歴を先頭に、不足分を他ユーザの候補で埋めたものを上流が返す
  // （併合・重複排除・期間の絞り込み・出現回数の集計はすべて上流で済んでいる）
  const { data: candidates, mutate: mutateCandidates } =
    useSWR<OpponentDeckCandidatesGetResponseType>(
      isOpen && record
        ? `/api/matches/opponent_deck_candidates?limit=${MAX_OPPONENT_DECK_CANDIDATES}`
        : null,
      fetchOpponentDeckCandidates,
    );

  const activeCandidates = useMemo<DeckHistory[]>(
    () => toDeckHistories(candidates?.data),
    [candidates],
  );
  const isCandidatesLoading = candidates === undefined;

  /*
   * 入力テキストにマッチする候補(空入力は全件)。表記か、アイコンのポケモン名のどれかに含まれれば当たる
   * (「ドラパ」と書いた候補も、アイコンがドラパルトなら「ドラパルト」で出る)。
   * ポケモン名の一覧は、何か打たれてから取る。届くまでは表記だけで探す
   */
  const spriteNames = usePokemonSpriteNames(opponentsDeckInfo.trim() !== "");
  const filteredHistories = useMemo(() => {
    if (!opponentsDeckInfo.trim()) return activeCandidates;
    return activeCandidates.filter((h) =>
      matchesNameOrSprites(opponentsDeckInfo, h.deckInfo, [h.sprite1, h.sprite2], spriteNames),
    );
  }, [opponentsDeckInfo, activeCandidates, spriteNames]);

  const [activePokemonSpriteSlot, setActivePokemonSpriteSlot] = useState<1 | 2>(1);

  const {
    isOpen: isOpenForPokemonSpriteModal,
    onOpen: onOpenForPokemonSpriteModal,
    onOpenChange: onOpenChangeForPokemonSpriteModal,
  } = useDisclosure();

  // 前回の入力(下書き)から始めたか。その旨と、消すボタンを出す
  const [isRestored, setIsRestored] = useState(false);
  // 保存が済み、フォームに残っている値がもう下書きではないか。次の入力を始めるとき(applyForm)に戻す
  const savedRef = useRef(false);

  // 入力欄をまとめて values にする
  const applyForm = (values: MatchFormValues) => {
    setSelectedTab(values.selectedTab);

    setQualifyingRoundFlg(values.qualifyingRoundFlg);
    setFinalTournamentFlg(values.finalTournamentFlg);

    setOpponentsDeckInfo(values.opponentsDeckInfo);

    setIsGoFirst(values.isGoFirst);
    setIsVictory(values.isVictory);
    setIsGroupMatchVictory(values.isGroupMatchVictory);

    setBo3Games(values.bo3Games);

    setIsDefaultVictory(values.isDefaultVictory);
    setIsDefaultDefeat(values.isDefaultDefeat);
    // 利用者が切り替えたのではないので、切り替えたときの整え(勝敗を選び直させる)は走らせない
    setPrevDefault({
      isDefaultVictory: values.isDefaultVictory,
      isDefaultDefeat: values.isDefaultDefeat,
    });
    setIsDisabled(values.isDefaultVictory || values.isDefaultDefeat);

    setYourPrizeCards(values.yourPrizeCards);
    setOpponentsPrizeCards(values.opponentsPrizeCards);

    setMemo(values.memo);
    setTagIds(values.tagIds);
    setIgnoreStatsFlg(values.ignoreStatsFlg);
    setIsTagManaging(false);

    setPokemonSprite1(values.pokemonSprite1);
    setPokemonSprite2(values.pokemonSprite2);
  };

  // 空のフォームに戻す。stage は「予選/本戦」に選んでおく値
  const resetForm = (stage: MatchStage) => {
    savedRef.current = false;
    setIsRestored(false);
    applyForm({ ...emptyMatchForm(), ...stage });
  };

  /*
   * 開いたときに、入力欄を整える。
   *
   * 書きかけの入力(下書き)があれば、その続きから始める。無ければ空にして、この記録で最後に追加した
   * 対戦と同じ「予選/本戦」を選んでおく(latestMatchStage)。大会では予選・本戦をそれぞれ続けて
   * 記録するので、毎回選び直さずに済む。
   *
   * 閉じるときには何もしない。以前は閉じるときに空へ戻していたが、閉じる処理と空へ戻す処理の
   * 順番しだいで「開いたまま空になった」と見え、下書きまで消してしまう。
   * effect で整えると前の値での描画が一度挟まるので、前回の開閉を控えて描画中に整える
   */
  const recordId = record?.id ?? "";
  const [prevIsOpen, setPrevIsOpen] = useState(false);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);

    if (isOpen) {
      const draft = recordId ? readMatchDraft(recordId) : null;
      setIsRestored(draft !== null);
      applyForm(draft ?? { ...emptyMatchForm(), ...latestMatchStage(matches) });
    }
  }

  const formValues = useMemo<MatchFormValues>(
    () => ({
      selectedTab,
      qualifyingRoundFlg,
      finalTournamentFlg,
      opponentsDeckInfo,
      pokemonSprite1,
      pokemonSprite2,
      isGoFirst,
      isVictory,
      isGroupMatchVictory,
      bo3Games,
      isDefaultVictory,
      isDefaultDefeat,
      yourPrizeCards,
      opponentsPrizeCards,
      memo,
      tagIds,
      ignoreStatsFlg,
    }),
    [
      selectedTab,
      qualifyingRoundFlg,
      finalTournamentFlg,
      opponentsDeckInfo,
      pokemonSprite1,
      pokemonSprite2,
      isGoFirst,
      isVictory,
      isGroupMatchVictory,
      bo3Games,
      isDefaultVictory,
      isDefaultDefeat,
      yourPrizeCards,
      opponentsPrizeCards,
      memo,
      tagIds,
      ignoreStatsFlg,
    ],
  );

  // 開いている間は、入力が変わるたびに下書きへ残す(空なら消す)。閉じ方・消え方によらず残るよう、
  // 閉じるときにまとめてではなく、そのつど書く
  useEffect(() => {
    if (!isOpen) {
      savedRef.current = false;
      return;
    }
    if (!recordId || savedRef.current) return;

    saveMatchDraft(recordId, formValues);
  }, [isOpen, recordId, formValues]);

  const attachHeader = useModalDragToClose(
    onClose,
    // 登録APIの実行中にドラッグで閉じられると、結果(成功/失敗トースト)を確認できないまま
    // フォームが消えてしまうため、実行中はドラッグを受け付けない
    { disabled: isSubmitting },
  );

  // 予選と決勝トーナメントの両方は選べない
  const isValidedFlg = !(qualifyingRoundFlg && finalTournamentFlg);

  const couldCreateFlg = (() => {
    // 不戦勝/不戦敗の場合は相手のデッキも勝敗も入力しないため、常に登録可能
    if (isDefaultVictory || isDefaultDefeat) return true;

    if (opponentsDeckInfo === "") return false;

    // BO3タブは各ゲームの先攻/後攻と勝敗がすべて入力されている必要がある
    if (selectedTab === "bo3") return isBO3GamesFilled(bo3Games);

    if (isGoFirst === "-1" || isVictory === "-1") return false;
    // チーム戦タブの場合はチームの勝敗（group_match_victory_flg）も必須
    if (selectedTab === "team" && isGroupMatchVictory === "-1") return false;

    return true;
  })();

  // 不戦勝/不戦敗の切り替えに合わせて相手情報・勝敗を整える。
  // effect で整えると切り替え前の入力での描画が一度挟まるので、前回の値を控えて描画中に整える
  if (
    prevDefault.isDefaultVictory !== isDefaultVictory ||
    prevDefault.isDefaultDefeat !== isDefaultDefeat
  ) {
    setPrevDefault({ isDefaultVictory, isDefaultDefeat });

    // 不戦勝/不戦敗が選択された場合
    if (isDefaultVictory || isDefaultDefeat) {
      setIsDisabled(true);

      setOpponentsDeckInfo("");

      setIsGoFirst("-1");

      setYourPrizeCards(0);
      setOpponentsPrizeCards(0);

      // 不戦勝/不戦敗は対戦が行われていないためゲームを登録しない
      setBo3Games(newGameInputs());

      if (isDefaultVictory) {
        setIsVictory("1");
        setIsGroupMatchVictory("1");
      } else {
        setIsVictory("0");
        setIsGroupMatchVictory("0");
      }

      // どちらかが戻された場合
    } else {
      setIsDisabled(false);

      setIsVictory("-1");
      setIsGroupMatchVictory("-1");
    }
  }

  const createMatch = async (onClose: () => void) => {
    // 連打による多重登録(同じ対戦結果が2件できる)を防ぐ。
    // state(isSubmitting)によるボタン無効化は再レンダー待ちの隙間があるため、ref で同期的に弾く
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);

    // BO3タブが選択されている場合はBO3(2本先取)として登録する
    const isBO3 = selectedTab === "bo3";
    // チーム戦タブが選択されている場合はチーム戦として登録する（BO3とは排他）
    const isGroupMatch = selectedTab === "team";
    const isDefault = isDefaultVictory || isDefaultDefeat;

    let games: GameRequestType[] = [];

    if (!isDefault) {
      const isInvalid = isBO3
        ? !isBO3GamesFilled(bo3Games)
        : isGoFirst === "-1" || isVictory === "-1";

      if (isInvalid) {
        addToast({
          title: "エラーが発生しました",
          description: <>エラーが発生しました</>,
          color: "danger",
          timeout: 5000,
        });

        // 入力し直して再登録できるよう、モーダルは開いたままにする
        submittingRef.current = false;
        setIsSubmitting(false);

        return;
      }

      if (isBO3) {
        // 2本先取で決着した時点までのゲームを登録する（2-0なら2件、2-1なら3件）
        games = submittedGames(bo3Games).map((game) => ({
          go_first: game.goFirst === "1",
          winnging_flg: game.victory === "1",
          your_prize_cards: game.yourPrizeCards,
          opponents_prize_cards: game.opponentsPrizeCards,
          memo: "",
        }));
      } else {
        games = [
          {
            go_first: isGoFirst === "1",
            winnging_flg: isVictory === "1",
            your_prize_cards: yourPrizeCards,
            opponents_prize_cards: opponentsPrizeCards,
            memo: "",
          },
        ];
      }
    }

    // position(1/2)を必ず付与してスロットを固定する(空スロットを詰めない)
    const pokemon_sprites: MatchPokemonSpriteType[] = [];

    if (pokemonSprite1) {
      pokemon_sprites.push({ id: pokemonSprite1.id, position: 1 });
    }

    if (pokemonSprite2) {
      pokemon_sprites.push({ id: pokemonSprite2.id, position: 2 });
    }

    // BO3の対戦全体の勝敗はゲームの勝敗から導出する（不戦勝/不戦敗はトグルの値を使う）。
    // 両者引き分け(ダブルドロー)はBO3でのみ発生する。
    const victoryFlg = isBO3 && !isDefault ? bo3VictoryFlg(bo3Games) : isVictory === "1";
    const drawFlg = isBO3 && !isDefault ? bo3DrawFlg(bo3Games) : false;

    const match: MatchCreateRequestType = {
      record_id: record ? record.id : "",
      deck_id: record ? record.deck_id : "",
      deck_code_id: record ? record.deck_code_id : "",
      opponents_user_id: "",
      bo3_flg: isBO3,
      group_match_flg: isGroupMatch,
      qualifying_round_flg: qualifyingRoundFlg,
      final_tournament_flg: finalTournamentFlg,
      default_victory_flg: isDefaultVictory,
      default_defeat_flg: isDefaultDefeat,
      victory_flg: victoryFlg,
      draw_flg: drawFlg,
      // チーム戦のときのみチームの勝敗を設定（個人戦では常に false）
      // 不戦勝の場合はチームも勝ちとして扱う
      group_match_victory_flg:
        isGroupMatch && (isDefaultVictory || isGroupMatchVictory === "1"),
      opponents_deck_info: opponentsDeckInfo,
      memo: memo,
      games: games,
      pokemon_sprites: pokemon_sprites,
      tag_ids: tagIds,
      ignore_stats_flg: ignoreStatsFlg,
    };

    const toastId = addToast({
      title: "対戦結果を追加中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    // サーバへの保存が済んだか。済んだあとの後処理(一覧への追加・環境リターンの準備)で例外が出ても、
    // 「追加に失敗」とは出さない。フォームは入力を残したまま開いているので、そう出すともう一度押されて、
    // 同じ対戦が二重に入る
    let saved = false;
    // 一覧に足せたか
    let listed = false;

    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(match),
      });

      // 1つの記録に入れられる対戦結果の上限(core-apiserver の MaxMatchesPerRecord)に達している。
      // 対戦結果の追加が 409 を返すのは、この場合だけ
      if (res.status === 409) {
        throw new Error(
          "この記録に追加できる対戦結果の上限に達しています。続きは、新しい記録を作って追加してください",
        );
      }

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      saved = true;
      // 登録した内容が次に開いたときに出てこないよう、下書きを消す。フォームにはまだ値が残っているので、
      // このあと閉じる・空に戻すまでは書き直さない
      savedRef.current = true;
      if (recordId) removeMatchDraft(recordId);

      const ret: MatchCreateResponseType = await res.json();

      if (toastId) {
        closeToast(toastId);
      }

      setMatches((prev) => {
        if (!prev) return [ret];
        return [...prev, ret];
      });
      listed = true;

      triggerNotificationsRefresh();
      // 使用デッキのきずなLv.が動く(対戦の数・勝敗・メモ)
      refreshKizuna();

      // 「続けて対戦結果を追加する」で直前に入力した相手のデッキ(スプライト含む)が候補に出るよう、
      // 相手のデッキ候補を取り直しておく(自身の履歴は上流でキャッシュしていないので即座に反映される)。
      mutateCandidates();

      // 施策E-1: 現在の対戦環境で、使用デッキがこの相手のデッキに何勝何敗かを返す。
      // 出すときはフォームを閉じずにリセットして背後に残し(「続けて追加」でそのまま入力可)、
      // その上にリターンのシートを重ねる。シートが「追加しました」を伝えるため成功トーストは出さない。
      // 記録が集計対象外(ignore_stats_flg)のときは出さない(集計に今の1戦が入らないため)。
      // 使用デッキ・相手のスプライトが無いとき、記録が現在の対戦環境に入っていない(遡り記録)ときも
      // 出さない(fetchOpponentMatchup が null を返す)。
      // この対戦だけを集計から外したときも同じ理由で出さない。
      const includeInStats = !record?.ignore_stats_flg && !ignoreStatsFlg;
      // 環境リターンは添えもの。用意できなければ、出さずにいつもの完了へ進む
      let matchup: OpponentMatchup | null = null;
      if (includeInStats && record) {
        try {
          matchup = await fetchOpponentMatchup({
            userId: record.user_id,
            deckId: record.deck_id,
            regulationId: record.regulation_id,
            eventDate: record.event_date,
            createdAt: record.created_at,
            sprites: pokemon_sprites,
          });
        } catch (error) {
          console.error(error);
        }
      }
      if (matchup) {
        setReturnData({
          opponentName: opponentsDeckInfo,
          opponentSprites: pokemon_sprites,
          matchup,
          victory: victoryFlg,
          draw: drawFlg,
        });
        setReturnOpen(true);
        // 背後のフォームは開いたままなので、開き直しでの初期化は走らない。
        // 「続けて追加」で次の対戦に同じ予選/本戦が選ばれているよう、登録した値を残す
        resetForm({ qualifyingRoundFlg, finalTournamentFlg });
      } else {
        addToast({
          title: "対戦結果の追加が完了",
          description: "対戦結果を追加しました",
          color: "success",
          timeout: 3000,
        });
        onClose();
      }
    } catch (error) {
      console.error(error);

      const errorMessage =
        errorMessageOf(error);

      if (toastId) {
        closeToast(toastId);
      }

      if (saved) {
        // 保存は済んでいる。応答を読めず一覧に足せなかったときだけ、取り直しを促す
        addToast({
          title: "対戦結果の追加が完了",
          description: listed
            ? "対戦結果を追加しました"
            : "対戦結果を追加しました。一覧に出ないときは、画面を読み込み直してください",
          color: "success",
          timeout: 5000,
        });
        onClose();
        return;
      }

      addToast({
        title: "対戦結果の追加に失敗",
        description: (
          <>
            対戦結果の追加に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      // 失敗時は閉じない。入力内容を保持したまま、そのまま再登録(リトライ)できるようにする
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // BO1 / BO3 / チーム戦タブで共通の入力フォーム
  // mode に応じてゲームの入力欄（1ゲーム or BO3の複数ゲーム）とチームの勝敗欄を切り替える
  //
  // CardBody の overflow-visible は iOS のスクロール不能対策。
  // HeroUI の CardBody は overflow-y-auto を持つが実際には溢れないため、その上に指を置いた
  // スワイプが usePreventScroll(react-aria) に殺され、モーダルがスクロールしなくなる
  const renderMatchForm = (mode: "bo1" | "bo3" | "team") => {
    const showGroupMatch = mode === "team";
    const isBO3 = mode === "bo3";

    return (
      <div className="flex flex-col gap-2 pt-0">
        <StageCard
          qualifyingRoundFlg={qualifyingRoundFlg}
          finalTournamentFlg={finalTournamentFlg}
          isValidedFlg={isValidedFlg}
          setQualifyingRoundFlg={setQualifyingRoundFlg}
          setFinalTournamentFlg={setFinalTournamentFlg}
        />

        <OpponentDeckCard
          opponentsDeckInfo={opponentsDeckInfo}
          setOpponentsDeckInfo={setOpponentsDeckInfo}
          pokemonSprite1={pokemonSprite1}
          pokemonSprite2={pokemonSprite2}
          setPokemonSprite1={setPokemonSprite1}
          setPokemonSprite2={setPokemonSprite2}
          setActivePokemonSpriteSlot={setActivePokemonSpriteSlot}
          onOpenForPokemonSpriteModal={onOpenForPokemonSpriteModal}
          isDisabled={isDisabled}
          isDefaultVictory={isDefaultVictory}
          isDefaultDefeat={isDefaultDefeat}
          isOpponentsDeckInfoTooLong={isOpponentsDeckInfoTooLong}
          activeCandidates={activeCandidates}
          filteredHistories={filteredHistories}
          isCandidatesLoading={isCandidatesLoading}
        />

        <ResultCards
          isBO3={isBO3}
          showGroupMatch={showGroupMatch}
          bo3Games={bo3Games}
          updateBO3Game={updateBO3Game}
          isDisabled={isDisabled}
          isGoFirst={isGoFirst}
          setIsGoFirst={setIsGoFirst}
          isVictory={isVictory}
          setIsVictory={setIsVictory}
          yourPrizeCards={yourPrizeCards}
          opponentsPrizeCards={opponentsPrizeCards}
          setYourPrizeCards={setYourPrizeCards}
          setOpponentsPrizeCards={setOpponentsPrizeCards}
          isGroupMatchVictory={isGroupMatchVictory}
          setIsGroupMatchVictory={setIsGroupMatchVictory}
        />

        {/* textarea 自身に overflow を持たせると、その上のスワイプが iOS で
            モーダルのスクロールに繋がらない。内容の高さまで伸ばし、スクロールはモーダルに任せる */}
        <div className="flex flex-col gap-2">
          <Textarea
            ref={memoRef}
            size="md"
            className=""
            label="対戦メモ"
            value={memo}
            placeholder={MATCH_MEMO_PLACEHOLDER}
            minRows={MATCH_MEMO_MIN_ROWS}
            maxRows={999}
            classNames={{ input: "overflow-hidden" }}
            onChange={(e) => {
              const inputValue = e.target.value;
              setMemo(inputValue);
            }}
            onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
          />
          <MatchMemoChips memo={memo} onMemoChange={setMemo} textareaRef={memoRef} place="create" />
        </div>
      </div>
    );
  };

  return (
    <>
      <PokemonSpriteModal
        pokemonSprite1={pokemonSprite1}
        setPokemonSprite1={setPokemonSprite1}
        pokemonSprite2={pokemonSprite2}
        setPokemonSprite2={setPokemonSprite2}
        isOpen={isOpenForPokemonSpriteModal}
        onOpenChange={onOpenChangeForPokemonSpriteModal}
        initialActiveSlot={activePokemonSpriteSlot}
      />

      {/* 施策E-1: 対戦追加の完了後に、現在の対戦環境での使用デッキ対この相手の勝率を重ねて出す。
          「続けて対戦結果を追加する」はシートを閉じるだけ(背後のリセット済みフォームで続けて入力)、
          「閉じる」はフォームごと閉じる。 */}
      {returnData && (
        <EnvironmentReturnModal
          isOpen={returnOpen}
          savedLabel="対戦結果を追加しました"
          opponentName={returnData.opponentName}
          opponentSprites={returnData.opponentSprites}
          matchup={returnData.matchup}
          victory={returnData.victory}
          draw={returnData.draw}
          primaryCta={{
            label: "続けて対戦結果を追加する",
            onPress: () => setReturnOpen(false),
          }}
          secondaryCta={{
            label: "閉じる",
            onPress: () => {
              setReturnOpen(false);
              onClose();
            },
          }}
        />
      )}

      <Modal
        size="md"
        placement="bottom"
        isDismissable={false}
        // 登録APIの実行中はESCキーでも閉じられないようにする
        // (isDisabled は不戦勝/不戦敗の選択中を表すフラグなので、ここでは使わない)
        isKeyboardDismissDisabled={isSubmitting}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        hideCloseButton
        /*
         * --visual-viewport-height は HeroUI が wrapper に付ける「実際に見えている高さ」。
         * iOS はキーボードが出てもレイアウトビューポート(= 100dvh)を縮めないため、100dvh 基準だと
         * シートが wrapper からはみ出し、下端がキーボードの裏に隠れる。隠れた入力欄を見せようと
         * ブラウザがビューポートごと押し上げるので、ヘッダーが画面外へ出てスクロールでも戻せなくなる。
         *
         * min() で可視領域を上限にする。キーボードが無いときは従来どおり 100dvh-108px、
         * キーボードが出ているときは残った可視領域いっぱい(= 108px を更に削らない)になる。
         */
        className="h-[min(calc(100dvh-108px),var(--visual-viewport-height,100dvh))] max-h-[min(calc(100dvh-108px),var(--visual-viewport-height,100dvh))] my-0 rounded-b-none"
        classNames={{
          base: "sm:max-w-full",
          ...closingPassthroughClassNames(isOpen),
        }}
      >
        <ModalContent>
          {(onClose) => (
            <>
              {/* スワイプ検知 */}
              <ModalHeader
                ref={attachHeader}
                className="px-3 py-3 flex flex-col gap-1 cursor-grab touch-none"
              >
                {/* スワイプバー */}
                <div className="mx-auto h-1 w-32 mb-1.5 rounded-full bg-default-300" />
                <div>対戦結果を追加</div>
              </ModalHeader>
              <ModalBody
                data-keyboard-scroll-container
                className="flex flex-col gap-0 px-1 py-1 pb-0 overflow-y-auto"
              >
                {isRestored && (
                  <div className="mx-1 mb-2 flex items-center justify-between gap-2 rounded-xl bg-default-100 py-1 pl-3 pr-1">
                    <span className="text-tiny text-default-600">前回の入力の続きです</span>
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={isSubmitting}
                      className="shrink-0 font-bold"
                      onPress={() => resetForm(latestMatchStage(matches))}
                    >
                      入力を消す
                    </Button>
                  </div>
                )}

                <Tabs
                  fullWidth
                  size="sm"
                  className="left-0 right-0 pl-1 pr-1 font-bold"
                  // 収まっている間は overflow-x-scroll を打ち消す(useFittedTabList)。
                  // 残すとタブバー上のスワイプが iOS でモーダルのスクロールに繋がらない
                  ref={tabListRef}
                  classNames={{ tabList: tabListFitClass }}
                  selectedKey={selectedTab}
                  onSelectionChange={(key) => setSelectedTab(key as string)}
                >
                  <Tab key="bo1" title="BO1">
                    {renderMatchForm("bo1")}
                  </Tab>
                  {/* BO3は一旦提供を停止しているため無効化する */}
                  <Tab key="bo3" title="BO3">
                    {renderMatchForm("bo3")}
                  </Tab>
                  <Tab key="team" title="チーム戦">
                    {renderMatchForm("team")}
                  </Tab>
                </Tabs>

                {/* タグ付与は全タブ共通。たたんだアコーディオンで本文の一番下に置く。
                    下端がフッターに詰まらないよう余白を確保する。 */}
                {!isSubmitting && (
                  <div className="flex flex-col gap-3 px-2 pt-1 pb-5">
                    <MemoTagSelectorAccordion
                      selectedTagIds={tagIds}
                      onChange={setTagIds}
                      onManageModeChange={setIsTagManaging}
                    />
                    <MemoMatchIgnoreStatsOption
                      name="create-match-ignore-stats"
                      isSelected={ignoreStatsFlg}
                      onValueChange={setIgnoreStatsFlg}
                      recordIgnored={record?.ignore_stats_flg ?? false}
                    />
                  </div>
                )}
              </ModalBody>
              <ModalFooter
                className={`pt-2 ${isIOSDevice ? "pb-5" : "pb-2"} flex items-center max-[389px]:px-4`}
              >
                {/* 幅 390px 未満の端末(360px・375px が多い)では、文字が2行・3行に折れていた。
                    左右の余白(ModalFooter の max-[389px]:px-4)と間隔を詰めて1段に収め、
                    それでも収まらない幅(344px 以下)ではスイッチを2段に積む */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-[390px]:gap-x-6">
                    <Switch
                      name="create-match-default-victory"
                      size="md"
                      classNames={{ label: "whitespace-nowrap" }}
                      isDisabled={isDisabled && isDefaultDefeat}
                      isSelected={isDefaultVictory}
                      onValueChange={(isSelected) => {
                        setPokemonSprite1(null);
                        setPokemonSprite2(null);
                        setIsDefaultVictory(isSelected);
                      }}
                    >
                      不戦勝
                    </Switch>
                    <Switch
                      name="create-match-default-defeat"
                      size="md"
                      classNames={{ label: "whitespace-nowrap" }}
                      isDisabled={isDisabled && isDefaultVictory}
                      isSelected={isDefaultDefeat}
                      onValueChange={(isSelected) => {
                        setPokemonSprite1(null);
                        setPokemonSprite2(null);
                        setIsDefaultDefeat(isSelected);
                      }}
                    >
                      不戦敗
                    </Switch>
                  </div>
                </div>
                <Button
                  color="primary"
                  variant="solid"
                  // isSubmitting: 登録APIの実行中の連打による多重登録を防ぐ。
                  // 不戦勝/不戦敗(isDisabled)の場合は couldCreateFlg が効かないため、これが唯一のガードになる
                  isDisabled={
                    isSubmitting ||
                    isTagManaging ||
                    !isValidedFlg ||
                    isOpponentsDeckInfoTooLong ||
                    (!isDisabled && !couldCreateFlg)
                  }
                  isLoading={isSubmitting}
                  onPress={() => {
                    createMatch(onClose);
                  }}
                  className="font-bold"
                >
                  作成
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}

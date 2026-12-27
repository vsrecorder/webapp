"use client";

import { useState, useRef, useMemo, useEffect, useLayoutEffect } from "react";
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

import { LuTrash2 } from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import HScrollRow from "@app/components/atoms/HScrollRow";
import ChoiceButtonGroup from "@app/components/molecules/ChoiceButtonGroup";
import MatchMemoChips from "@app/components/molecules/MatchMemoChips";
import {
  MATCH_MEMO_MIN_ROWS,
  MATCH_MEMO_PLACEHOLDER,
  ensureTemplateLine,
  templateLineEnd,
} from "@app/utils/matchMemoTemplate";
import PokemonSpriteSelectButton from "@app/components/molecules/PokemonSpriteSelectButton";
import PrizeCardsStepper from "@app/components/molecules/PrizeCardsStepper";
import PokemonSpriteModal from "@app/components/organisms/Match/Modal/PokemonSpriteModal";
import TagSelectorAccordion from "@app/components/organisms/Tag/TagSelectorAccordion";
import MatchIgnoreStatsOption from "@app/components/organisms/Match/MatchIgnoreStatsOption";
import DeleteMatchModal from "@app/components/organisms/Match/Modal/DeleteMatchModal";
import BO3GamesInput from "@app/components/organisms/Match/BO3GamesInput";

import { MatchGetResponseType } from "@app/types/match";
import { MatchUpdateRequestType, MatchUpdateResponseType } from "@app/types/match";
import { GameRequestType } from "@app/types/game";
import { PokemonSpriteType, MatchPokemonSpriteType } from "@app/types/pokemon_sprite";

import { useFittedTabList } from "@app/hooks/useFittedTabList";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import {
  scrollIntoViewAfterKeyboard,
  scrollToTopAfterKeyboard,
} from "@app/utils/keyboard";
import { CDN_ORIGIN } from "@app/utils/cdn";
import { getSpriteBySlot } from "@app/utils/spriteSlot";
import {
  DeckHistory,
  MAX_OPPONENT_DECK_CANDIDATES,
  fetchOpponentDeckCandidates,
  toDeckHistories,
} from "@app/utils/opponentDeckCandidates";
import { matchesNameOrSprites } from "@app/utils/searchText";
import { usePokemonSpriteNames } from "@app/hooks/usePokemonSpriteNames";
import { OpponentDeckCandidatesGetResponseType } from "@app/types/opponent_deck_candidate";
import { closingPassthroughClassNames } from "@app/utils/modal";
import { refreshKizuna } from "@app/utils/kizunaClient";
import { refreshRecordingNow } from "@app/utils/recordingNowClient";
import {
  MAX_OPPONENTS_DECK_INFO_LENGTH,
  exceedsTextLength,
} from "@app/utils/textLength";
import {
  GameInput,
  newGameInputs,
  submittedGames,
  bo3VictoryFlg,
  bo3DrawFlg,
  isBO3GamesFilled,
  toGameInputs,
} from "@app/utils/bo3";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";
import {
  type MatchFormValues,
  matchFormKey,
  readMatchEditDraft,
  removeMatchEditDraft,
  saveMatchEditDraft,
} from "@app/utils/matchDraft";

const SPRITE_BASE_URL = `${CDN_ORIGIN}/images/pokemon-sprites`;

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

// 保存済みの対戦を、入力欄の値の形にする
function matchToFormValues(match: MatchGetResponseType): MatchFormValues {
  // position でスロットを固定して復元する(空スロットは化けない)
  const sprite = (slot: 1 | 2): PokemonSpriteType | null => {
    const found = getSpriteBySlot(match.pokemon_sprites, slot);

    return found
      ? {
          id: found.id,
          name: "",
          image_url: `${SPRITE_BASE_URL}/${found.id.replace(/^0+(?!$)/, "")}.png`,
        }
      : null;
  };

  const isDefaultVictory = match.default_victory_flg ?? false;
  const isDefaultDefeat = match.default_defeat_flg ?? false;

  const values: MatchFormValues = {
    // BO3 / チーム戦 / BO1 は排他なので、フラグからタブを決める
    selectedTab: match.bo3_flg ? "bo3" : match.group_match_flg ? "team" : "bo1",
    qualifyingRoundFlg: match.qualifying_round_flg ?? false,
    finalTournamentFlg: match.final_tournament_flg ?? false,
    opponentsDeckInfo: match.opponents_deck_info ?? "",
    pokemonSprite1: sprite(1),
    pokemonSprite2: sprite(2),
    isGoFirst: match.games?.[0]?.go_first ? "1" : "0",
    isVictory: match.victory_flg ? "1" : "0",
    isGroupMatchVictory: match.group_match_victory_flg ? "1" : "0",
    // 登録済みのゲームをBO3の入力値にする(BO1でもタブ切替時に活きるよう常に入れる)
    bo3Games: toGameInputs(match.games),
    isDefaultVictory,
    isDefaultDefeat,
    yourPrizeCards: match.games?.[0]?.your_prize_cards ?? 0,
    opponentsPrizeCards: match.games?.[0]?.opponents_prize_cards ?? 0,
    memo: match.memo ?? "",
    tagIds: (match.tags ?? []).map((tag) => tag.id),
    ignoreStatsFlg: match.ignore_stats_flg ?? false,
  };

  if (!isDefaultVictory && !isDefaultDefeat) return values;

  // 不戦勝/不戦敗は、画面でそう切り替えたときと同じ形にそろえる(相手情報とゲームは持たない)
  return {
    ...values,
    opponentsDeckInfo: "",
    isGoFirst: "-1",
    isVictory: isDefaultVictory ? "1" : "0",
    isGroupMatchVictory: isDefaultVictory ? "1" : "0",
    bo3Games: newGameInputs(),
    yourPrizeCards: 0,
    opponentsPrizeCards: 0,
  };
}

type Props = {
  match: MatchGetResponseType | null;
  setMatches: Dispatch<SetStateAction<MatchGetResponseType[] | null>>;
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
  /*
   * 開いたときにメモへ用意しておく行の型(「次に試すこと：」など。utils/matchMemoTemplate)。
   * 記録の詳細画面の「次に向けて」から開いたときに渡る。行が無ければ足し、メモ欄まで送って
   * その行の末尾にカーソルを置く(メモ欄の下のボタンを押したときと同じ結果)。
   */
  focusMemoLine?: string | null;
};

// モーダルがせり上がり終えるのを待ってからメモ欄へ送る(開く動きの途中で送ると位置がずれる)
const FOCUS_MEMO_LINE_DELAY_MS = 450;

export default function UpdateMatchModal({
  match,
  setMatches,
  isOpen,
  onOpenChange,
  onClose,
  focusMemoLine = null,
}: Props) {
  // 選択中のタブ（"bo1" / "bo3" / "team"）。
  // "bo3" はBO3(2本先取)、"team" はチーム戦として登録する（BO3とチーム戦は排他）
  const [selectedTab, setSelectedTab] = useState("bo1");
  // タブの列は、収まっている間だけスクロールの箱でなくす(はみ出す幅の端末では横に送れるようにする)
  const { tabListRef, tabListFitClass } = useFittedTabList();

  // BO3の各ゲームの入力値（最大3ゲーム）
  const [bo3Games, setBo3Games] = useState<GameInput[]>(newGameInputs());

  // BO3の指定インデックスのゲームを部分更新する
  const updateBO3Game = (index: number, patch: Partial<GameInput>) => {
    setBo3Games((prev) =>
      prev.map((game, i) => (i === index ? { ...game, ...patch } : game)),
    );
  };

  const [qualifyingRoundFlg, setQualifyingRoundFlg] = useState(false);
  const [finalTournamentFlg, setFinalTournamentFlg] = useState(false);

  const [opponentsDeckInfo, setOpponentsDeckInfo] = useState<string>("");

  // 上限を超えたままではAPIが400を返すため、更新ボタンを押せないようにする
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
  // この対戦を戦績集計から外すか
  const [ignoreStatsFlg, setIgnoreStatsFlg] = useState(false);
  // タグ管理中は「更新」やモーダルのクローズを無効化する
  const [isTagManaging, setIsTagManaging] = useState<boolean>(false);

  const [isDisabled, setIsDisabled] = useState(false);
  // 直前の描画での不戦勝/不戦敗。切り替わったときに、相手情報・勝敗を整えるのに使う(下)
  const [prevDefault, setPrevDefault] = useState({ isDefaultVictory, isDefaultDefeat });

  // 更新APIの実行中かどうか。実行中は更新ボタンを無効化し、Esc・ドラッグでも閉じられないようにする。
  // isDisabled は「不戦勝/不戦敗の選択中(相手情報の入力欄を無効化)」の意味であり、実行中フラグではない。
  const [isSubmitting, setIsSubmitting] = useState(false);
  // 連打対策の最終防衛線。state の再レンダーを待たずに同期的に多重実行を弾く
  const submittingRef = useRef(false);

  const [pokemonSprite1, setPokemonSprite1] = useState<PokemonSpriteType | null>(null);
  const [pokemonSprite2, setPokemonSprite2] = useState<PokemonSpriteType | null>(null);

  // モーダルが開いているときだけ相手のデッキ候補を取得する。
  // 自身の履歴を先頭に、不足分を他ユーザの候補で埋めたものを上流が返す
  // （併合・重複排除・期間の絞り込み・出現回数の集計はすべて上流で済んでいる）
  const { data: candidates } = useSWR<OpponentDeckCandidatesGetResponseType>(
    isOpen && match
      ? `/api/matches/opponent_deck_candidates?limit=${MAX_OPPONENT_DECK_CANDIDATES}`
      : null,
    fetchOpponentDeckCandidates,
  );

  const activeCandidates = useMemo<DeckHistory[]>(
    () => toDeckHistories(candidates?.data),
    [candidates],
  );
  const isCandidatesLoading = candidates === undefined;

  // 元の match データとの差分があるかを判定
  const hasChanges = useMemo(() => {
    if (!match) return false;

    if (qualifyingRoundFlg !== (match.qualifying_round_flg ?? false)) return true;
    if (finalTournamentFlg !== (match.final_tournament_flg ?? false)) return true;
    if (isDefaultVictory !== (match.default_victory_flg ?? false)) return true;
    if (isDefaultDefeat !== (match.default_defeat_flg ?? false)) return true;
    if (memo !== (match.memo ?? "")) return true;
    if (ignoreStatsFlg !== (match.ignore_stats_flg ?? false)) return true;

    // タグ付与の変更。表示は付与順(position)なので、集合だけでなく並び順の入れ替えも
    // 変更として扱う(同じ集合でも順序が変われば更新できるようにする)。
    const currentTagIds = (match.tags ?? []).map((tag) => tag.id);
    if (
      tagIds.length !== currentTagIds.length ||
      tagIds.some((id, index) => id !== currentTagIds[index])
    ) {
      return true;
    }

    // BO3 / チーム戦の切り替え、またはチームの勝敗が変更された場合
    if ((selectedTab === "bo3") !== (match.bo3_flg ?? false)) return true;
    if ((selectedTab === "team") !== (match.group_match_flg ?? false)) return true;
    if (selectedTab === "team") {
      if (isGroupMatchVictory !== (match.group_match_victory_flg ? "1" : "0"))
        return true;
    }

    if (!isDefaultVictory && !isDefaultDefeat) {
      if (opponentsDeckInfo !== (match.opponents_deck_info ?? "")) return true;

      if (selectedTab === "bo3") {
        // BO3はゲーム数の増減(2-0 ⇔ 2-1)と各ゲームの内容を比較する
        const games = submittedGames(bo3Games);
        const original = match.games ?? [];

        if (games.length !== original.length) return true;

        for (let i = 0; i < games.length; i++) {
          if (games[i].goFirst !== (original[i].go_first ? "1" : "0")) return true;
          if (games[i].victory !== (original[i].winnging_flg ? "1" : "0")) return true;
          if (games[i].yourPrizeCards !== (original[i].your_prize_cards ?? 0))
            return true;
          if (games[i].opponentsPrizeCards !== (original[i].opponents_prize_cards ?? 0))
            return true;
        }
      } else {
        if (isGoFirst !== (match.games?.[0]?.go_first ? "1" : "0")) return true;
        if (isVictory !== (match.victory_flg ? "1" : "0")) return true;
        if (yourPrizeCards !== (match.games?.[0]?.your_prize_cards ?? 0)) return true;
        if (opponentsPrizeCards !== (match.games?.[0]?.opponents_prize_cards ?? 0))
          return true;
      }

      if (
        (pokemonSprite1?.id ?? null) !==
        (getSpriteBySlot(match.pokemon_sprites, 1)?.id ?? null)
      )
        return true;
      if (
        (pokemonSprite2?.id ?? null) !==
        (getSpriteBySlot(match.pokemon_sprites, 2)?.id ?? null)
      )
        return true;
    }

    return false;
  }, [
    match,
    selectedTab,
    qualifyingRoundFlg,
    finalTournamentFlg,
    isDefaultVictory,
    isDefaultDefeat,
    memo,
    ignoreStatsFlg,
    opponentsDeckInfo,
    isGoFirst,
    isVictory,
    isGroupMatchVictory,
    yourPrizeCards,
    opponentsPrizeCards,
    bo3Games,
    pokemonSprite1,
    pokemonSprite2,
    tagIds,
  ]);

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

  const {
    isOpen: isOpenForDeleteMatchModal,
    onOpen: onOpenForDeleteMatchModal,
    onOpenChange: onOpenChangeForDeleteMatchModal,
  } = useDisclosure();

  // 更新APIの実行中にドラッグで閉じられると、結果(成功/失敗トースト)を確認できないまま
  // フォームが消えてしまうため、実行中はドラッグを受け付けない
  // (タグ管理中は妨げない: タグの削除は確認を挟んで即時反映されるので、
  //  ドラッグで閉じても失われる編集が無い)
  const attachHeader = useModalDragToClose(onClose, {
    disabled: isSubmitting,
  });

  // 前回の編集(下書き)から始めたか。その旨と、元に戻すボタンを出す
  const [isRestored, setIsRestored] = useState(false);
  // base は保存済みの対戦の内容、untouched は開いた時点の入力欄の内容(どちらも matchFormKey の文字列)。
  // 行の型を指定して開いたときは、メモにその行を足してあるので、2つは違う
  const [draftKeys, setDraftKeys] = useState({ base: "", untouched: "" });

  // 入力欄をまとめて values にする
  const applyForm = (values: MatchFormValues) => {
    setSelectedTab(values.selectedTab);
    setBo3Games(values.bo3Games);

    setQualifyingRoundFlg(values.qualifyingRoundFlg);
    setFinalTournamentFlg(values.finalTournamentFlg);

    setOpponentsDeckInfo(values.opponentsDeckInfo);

    setIsGoFirst(values.isGoFirst);
    setIsVictory(values.isVictory);
    setIsGroupMatchVictory(values.isGroupMatchVictory);

    setIsDefaultVictory(values.isDefaultVictory);
    setIsDefaultDefeat(values.isDefaultDefeat);
    // 利用者が切り替えたのではないので、切り替えたときの整え(勝敗を選び直させる)は走らせない。
    // 走ると、不戦勝の対戦を閉じたあとに開いた通常の対戦で、勝敗が未選択に戻ってしまう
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
    // 管理モードのまま閉じられるので、次に開いたときへ持ち越さない
    setIsTagManaging(false);

    setPokemonSprite1(values.pokemonSprite1);
    setPokemonSprite2(values.pokemonSprite2);
  };

  /*
   * 開くたびに入力欄を整える。
   *
   * 書きかけの編集(下書き)があれば、その続きから始める。無ければ対戦の内容にする。
   * 下書きは、書いたあとに対戦が直されていれば使わない(readMatchEditDraft)。
   * 閉じるときには何もしない(シートを下へ引いて閉じたときは Modal の onClose を通らないので、
   * 閉じるときの後始末には頼れない)。
   * effect で整えると前回の入力での描画が一度挟まるので、対戦と開閉を控えておき、
   * 変わったときに描画中に整える
   */
  useSyncOnChange({ match, isOpen }, () => {
    if (!match || !isOpen) return;

    const saved = matchToFormValues(match);
    const base = matchFormKey(saved);
    const draft = readMatchEditDraft(match.id, base);

    const start = draft ?? saved;
    const values = focusMemoLine
      ? { ...start, memo: ensureTemplateLine(start.memo, focusMemoLine).memo }
      : start;

    setIsRestored(draft !== null);
    setDraftKeys({ base, untouched: matchFormKey(draft ? saved : values) });
    applyForm(values);
  });

  // 下書きを捨てて、保存済みの対戦の内容に戻す
  const discardDraft = () => {
    if (!match) return;

    setIsRestored(false);
    setDraftKeys((keys) => ({ ...keys, untouched: keys.base }));
    applyForm(matchToFormValues(match));
  };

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

  // 開いている間は、入力が変わるたびに下書きへ残す。閉じ方・消え方によらず残るよう、そのつど書く。
  // 保存済みの内容と同じ・開いたときのまま(行の型を足しただけ)なら、下書きは残さない
  const matchId = match?.id ?? "";
  useEffect(() => {
    if (!isOpen || !matchId) return;

    if (!hasChanges || matchFormKey(formValues) === draftKeys.untouched) {
      removeMatchEditDraft(matchId);
    } else {
      saveMatchEditDraft(matchId, draftKeys.base, formValues);
    }
  }, [isOpen, matchId, formValues, hasChanges, draftKeys]);

  // 行の型を指定して開かれたら、メモ欄まで送り、その行の末尾にカーソルを置く。
  // iOS はタップの外からのフォーカスではキーボードを出さないが、メモ欄は見える位置に来る
  useEffect(() => {
    if (!isOpen || !focusMemoLine) return;

    const timer = setTimeout(() => {
      const el = memoRef.current;
      if (!el) return;

      el.scrollIntoView({ block: "center" });
      el.focus({ preventScroll: true });

      const end = templateLineEnd(el.value, focusMemoLine);
      if (end >= 0) el.setSelectionRange(end, end);
    }, FOCUS_MEMO_LINE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [isOpen, focusMemoLine]);

  // 予選と決勝トーナメントの両方は選べない
  const isValidedFlg = !(qualifyingRoundFlg && finalTournamentFlg);

  const couldUpdateFlg = (() => {
    // 不戦勝/不戦敗の場合は相手のデッキも勝敗も入力しないため、常に更新可能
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

  const updateMatch = async (onClose: () => void) => {
    // 連打による多重実行を防ぐ。
    // state(isSubmitting)によるボタン無効化は再レンダー待ちの隙間があるため、ref で同期的に弾く
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);

    // BO3タブが選択されている場合はBO3(2本先取)として更新する
    const isBO3 = selectedTab === "bo3";
    // チーム戦タブが選択されている場合はチーム戦として更新する（BO3とは排他）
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

        // 入力し直して再更新できるよう、モーダルは開いたままにする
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

    const data: MatchUpdateRequestType = {
      record_id: match?.record_id ?? "",
      deck_id: match?.deck_id ?? "",
      deck_code_id: match?.deck_code_id ?? "",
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
      title: "対戦結果を更新中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    try {
      const res = await fetch(`/api/matches/${match?.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      // 更新した内容が次に開いたときに「前回の編集」として出てこないよう、下書きを消す
      // (このあと書き直されても、更新で対戦の内容が変わっているので、次に開いたときには使われない)
      if (matchId) removeMatchEditDraft(matchId);

      const ret: MatchUpdateResponseType = await res.json();

      if (toastId) {
        closeToast(toastId);
      }

      addToast({
        title: "対戦結果の更新が完了",
        description: "対戦結果を更新しました",
        color: "success",
        timeout: 3000,
      });

      setMatches((prev) => {
        if (!prev) return [ret];

        return prev.map((m) => (m.id === ret.id ? ret : m));
      });

      // 勝敗・メモの変更で使用デッキのきずなLv.が動く
      refreshKizuna();
      // 画面下の「続きを記録」バーとホームの記録中カードの勝敗を合わせる
      refreshRecordingNow();

      onClose();
    } catch (error) {
      console.error(error);

      const errorMessage =
        errorMessageOf(error);

      if (toastId) {
        closeToast(toastId);
      }

      addToast({
        title: "対戦結果の更新に失敗",
        description: (
          <>
            対戦結果の更新に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      // 失敗時は閉じない。入力内容を保持したまま、そのまま再更新(リトライ)できるようにする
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
              // 無視され、グループの内部状態だけで表示が決まる。そのままだと、予選や本戦の付いた
              // 対戦を開いても未選択に見え、外すのに2回押す必要があった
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
                name="update-match-round-type"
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
                name="update-match-round-type"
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
          <MatchMemoChips memo={memo} onMemoChange={setMemo} textareaRef={memoRef} place="update" />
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

      <DeleteMatchModal
        match={match}
        setMatches={setMatches}
        isOpen={isOpenForDeleteMatchModal}
        onOpenChange={onOpenChangeForDeleteMatchModal}
        onCloseForCallBackModal={onClose}
      />

      <Modal
        size="md"
        placement="bottom"
        isDismissable={false}
        // 更新APIの実行中はESCキーでも閉じられないようにする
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

                {/* 両端配置 */}
                <div className="flex items-center justify-between w-full">
                  {/* 左側 */}
                  <div className="flex flex-col items-start">
                    <div>対戦結果を編集</div>
                  </div>

                  {/* 右側(マウス主体の端末で AppModal が右上に出す × との間隔は AppModal 側が確保する)。
                      素の svg に onClick を付けると、ヘッダーのドラッグ判定(useModalDragToClose)が
                      マウスの押下を捕捉してクリックが届かないので、button にして判定の対象外にする */}
                  <button
                    type="button"
                    aria-label="この対戦結果を削除"
                    className="flex items-center text-xl text-red-500"
                    onClick={() => {
                      onOpenForDeleteMatchModal();
                    }}
                  >
                    <LuTrash2 />
                  </button>
                </div>
              </ModalHeader>
              <ModalBody
                data-keyboard-scroll-container
                className="flex flex-col gap-0 px-1 py-1 pb-0 overflow-y-auto"
              >
                {isRestored && (
                  <div className="mx-1 mb-2 flex items-center justify-between gap-2 rounded-xl bg-default-100 py-1 pl-3 pr-1">
                    <span className="text-tiny text-default-600">前回の編集の続きです</span>
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={isSubmitting}
                      className="shrink-0 font-bold"
                      onPress={discardDraft}
                    >
                      元に戻す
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
                  {/* 編集時は元の試合の種別に応じてタブを固定する */}
                  {/* group_match_flg と bo3_flg が共に false の場合のみ BO1 を有効化 */}
                  <Tab
                    key="bo1"
                    title="BO1"
                    isDisabled={
                      (match?.group_match_flg ?? false) || (match?.bo3_flg ?? false)
                    }
                  >
                    {renderMatchForm("bo1")}
                  </Tab>
                  {/* bo3_flg が true の場合のみ BO3 を有効化。押せないのは「登録済みの対戦の形式は
                      変えられない」からで、BO3 自体は追加で使える(以前は「BO3(準備中)」と出していた) */}
                  <Tab
                    key="bo3"
                    title="BO3"
                    isDisabled={!(match?.bo3_flg ?? false)}
                  >
                    {renderMatchForm("bo3")}
                  </Tab>
                  {/* group_match_flg が true の場合のみ チーム戦 を有効化 */}
                  <Tab
                    key="team"
                    title="チーム戦"
                    isDisabled={!(match?.group_match_flg ?? false)}
                  >
                    {renderMatchForm("team")}
                  </Tab>
                </Tabs>

                {/* タグ付与は全タブ共通。たたんだアコーディオンで本文の一番下に置く。
                    下端がフッターに詰まらないよう余白を確保する。 */}
                {!isSubmitting && (
                  <div className="flex flex-col gap-3 px-2 pt-1 pb-5">
                    <TagSelectorAccordion
                      selectedTagIds={tagIds}
                      onChange={setTagIds}
                      // 付与済みチップをタグ一覧の到着より先に描くため、対戦結果が持っているタグを渡す
                      knownTags={match?.tags ?? undefined}
                      onManageModeChange={setIsTagManaging}
                    />
                    <MatchIgnoreStatsOption
                      name="update-match-ignore-stats"
                      isSelected={ignoreStatsFlg}
                      onValueChange={setIgnoreStatsFlg}
                    />
                  </div>
                )}
              </ModalBody>
              <ModalFooter className="pt-2 pb-2 flex items-center max-[389px]:px-4">
                {/* 幅 390px 未満の端末(360px・375px が多い)では、文字が2行・3行に折れていた。
                    左右の余白(ModalFooter の max-[389px]:px-4)と間隔を詰めて1段に収め、
                    それでも収まらない幅(344px 以下)ではスイッチを2段に積む */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-[390px]:gap-x-6">
                    <Switch
                      name="update-match-default-victory"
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
                      name="update-match-default-defeat"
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
                  color="success"
                  variant="solid"
                  // isSubmitting: 更新APIの実行中の連打による多重実行を防ぐ。
                  // 不戦勝/不戦敗(isDisabled)の場合は couldUpdateFlg が効かないため、これが唯一のガードになる
                  isDisabled={
                    isSubmitting ||
                    isTagManaging ||
                    !isValidedFlg ||
                    isOpponentsDeckInfoTooLong ||
                    (!isDisabled && !couldUpdateFlg) ||
                    !hasChanges
                  }
                  isLoading={isSubmitting}
                  onPress={() => {
                    updateMatch(onClose);
                  }}
                  className="font-bold"
                >
                  更新
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}

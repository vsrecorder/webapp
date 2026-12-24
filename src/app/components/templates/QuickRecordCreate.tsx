"use client";

import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import useSWR from "swr";
import {
  Card,
  CardBody,
  Button,
  Input,
  Textarea,
  Accordion,
  AccordionItem,
  Skeleton,
  Spinner,
  useDisclosure,
  addToast,
  closeToast,
} from "@heroui/react";
import HydratedDatePicker from "@app/components/molecules/HydratedDatePicker";
import { LuFilePen, LuSlidersHorizontal, LuCircleSlash, LuStar } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";
import { CalendarDate, today } from "@internationalized/date";

import PokemonSprite from "@app/components/atoms/PokemonSprite";
import HScrollRow from "@app/components/atoms/HScrollRow";
import KizunaDeckSprites from "@app/components/molecules/KizunaDeckSprites";
import ChoiceButtonGroup from "@app/components/molecules/ChoiceButtonGroup";
import MatchMemoChips from "@app/components/molecules/MatchMemoChips";
import { preloadRecordNextGymPrompt } from "@app/components/organisms/NextGym/RecordNextGymPrompt";
import { forgetRecordLists } from "@app/utils/recordListShape";
import { rememberRecordShape, rememberRecordMatchCount } from "@app/utils/recordSkeletonHint";
import { MATCH_MEMO_MIN_ROWS, MATCH_MEMO_PLACEHOLDER } from "@app/utils/matchMemoTemplate";
import OfficialEventGuideNote from "@app/components/molecules/OfficialEventGuideNote";
import PokemonSpriteSelectButton from "@app/components/molecules/PokemonSpriteSelectButton";
import PrizeCardsStepper from "@app/components/molecules/PrizeCardsStepper";
import PokemonSpriteModal from "@app/components/organisms/Match/Modal/PokemonSpriteModal";
import OfficialEventSelect from "@app/components/organisms/Record/OfficialEventSelect";
import TonamelEventInput from "@app/components/organisms/Record/TonamelEventInput";
import EnvironmentReturnModal from "@app/components/organisms/Record/Modal/EnvironmentReturnModal";

import {
  UnofficialEventCreateRequestType,
  UnofficialEventCreateResponseType,
} from "@app/types/unofficial_event";
import { RecordCreateRequestType, RecordCreateResponseType } from "@app/types/record";
import { DEFAULT_REGULATION_ID } from "@app/types/regulation";
import { isRecordableEventDate } from "@app/utils/eventDate";
import { defaultRegulationIdForOfficialEvent } from "@app/components/organisms/Record/officialEventHelpers";
import { MatchCreateRequestType } from "@app/types/match";
import { MatchPokemonSpriteType, PokemonSpriteType } from "@app/types/pokemon_sprite";
import { DeckData, isFavoritedDeck } from "@app/types/deck";
import { OpponentDeckCandidatesGetResponseType } from "@app/types/opponent_deck_candidate";
import { triggerNotificationsRefresh } from "@app/utils/notificationEvents";
import { refreshRecordingNow } from "@app/utils/recordingNowClient";
import { refreshKizuna } from "@app/utils/kizunaClient";
import { markRecordCreatedForPushPrompt } from "@app/utils/pushPrompt";
import { getSpriteBySlot } from "@app/utils/spriteSlot";
import {
  DeckHistory,
  MAX_OPPONENT_DECK_CANDIDATES,
  fetchOpponentDeckCandidates,
  toDeckHistories,
} from "@app/utils/opponentDeckCandidates";
import {
  MAX_EVENT_TITLE_LENGTH,
  MAX_OPPONENTS_DECK_INFO_LENGTH,
  exceedsTextLength,
} from "@app/utils/textLength";
import { useOfficialEventGuide } from "@app/hooks/useOfficialEventGuide";
import { fetchOpponentMatchup, OpponentMatchup } from "@app/utils/deckMatchup";
import { JST_TIME_ZONE } from "@app/utils/date";
import { ACCORDION_MOTION_PROPS } from "@app/utils/accordionMotion";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";
import { markRecordFormSubmitted, useRecordFormSteps } from "@app/hooks/useRecordFormSteps";

// ひらがなをカタカナに統一して比較できるようにする
const toKatakana = (str: string) =>
  str.replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));

// CalendarDate を YYYY-MM-DD 文字列へ変換する(公式イベント検索やISO日付生成に使う)
const calendarDateToYmd = (d: CalendarDate) =>
  `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

// 自分のデッキ一覧を取得する。「使用デッキ」の選択肢と、選択中デッキのスプライト表示に使う。
// upstream の /decks/all はアーカイブ済みを除外し、作成日の新しい順で返す。
// 失敗時は空配列ではなく throw する。空配列を返すと SWR が「デッキ0件」として扱い、
// サーバー側で渡した初期データ(fallbackData)を上書きして選択肢が消えてしまうため。
async function fetchDecks(url: string): Promise<DeckData[]> {
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`HTTP error: ${res.status}`);
  return res.json();
}

type EventType = "unofficial" | "official" | "tonamel";

type Props = {
  // 施策A-2 クイックスタートから渡される、作成済みデッキ。初期選択に使う。
  // 無ければデッキ未指定で開き、既にデッキを持っていれば画面上で選べる。
  deckId?: string;
  deckCodeId?: string;
  deckName?: string;
  // 「使用デッキ」の選択肢。サーバー側で取得したものを初期データとして受け取り、
  // 初回描画からデッキ候補を出す(後から現れるポップインを避ける)。
  // undefined はサーバー側の取得失敗を表し、その場合はクライアントで取り直す。
  initialDecks?: DeckData[];
  // 施策E-1: 記録直後の環境ベンチマーク・リターンの有効/無効(サーバのフラグをpropsで受ける)。
  envReturnEnabled?: boolean;
};

// 施策A-3: 記録作成と対戦入力を1画面に統合した簡素化フォーム。
// 必須は「相手のデッキ・先攻/後攻・勝ち負け」の3項目。イベントは自由形式＋当日を既定とし、
// 「詳細」でイベント種別(自由形式/公式)・開催日・サイド数・メモを任意に編集できる。
// 保存は (公式)記録→対戦 / (自由形式)自由形式イベント→記録→対戦 の順にAPIを呼ぶ
// (既存の RecordCreate/CreateMatchModal と同じ流儀)。
export default function TemplateQuickRecordCreate({
  deckId = "",
  deckCodeId = "",
  deckName = "",
  initialDecks,
  envReturnEnabled = true,
}: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const userId = session?.user?.id ?? "";

  // 施策E-1: 記録直後の環境リターン(現在の対戦環境での使用デッキ対この相手の勝率)。
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnData, setReturnData] = useState<{
    recordId: string;
    opponentName: string;
    opponentSprites: MatchPokemonSpriteType[];
    matchup: OpponentMatchup; // 今の1戦を含む通算
    victory: boolean;
  } | null>(null);
  // リターンから記録詳細ページへ遷移する間、全画面オーバーレイで操作をブロックする。
  const [isNavigating, setIsNavigating] = useState(false);

  // 使用デッキ(任意)。クイックスタートから引き継いだデッキを初期選択とし、
  // 画面上の選択で差し替えられるようにするため state で持つ。
  const [selectedDeckId, setSelectedDeckId] = useState(deckId);
  const [selectedDeckCodeId, setSelectedDeckCodeId] = useState(deckCodeId);

  // 必須3項目
  const [opponentsDeckInfo, setOpponentsDeckInfo] = useState("");
  const [goFirst, setGoFirst] = useState<boolean | null>(null);
  const [victory, setVictory] = useState<boolean | null>(null);

  // 相手のデッキのスプライト(任意・最大2枠)
  const [pokemonSprite1, setPokemonSprite1] = useState<PokemonSpriteType | null>(null);
  const [pokemonSprite2, setPokemonSprite2] = useState<PokemonSpriteType | null>(null);
  const [activeSpriteSlot, setActiveSpriteSlot] = useState<1 | 2>(1);
  const {
    isOpen: isSpriteOpen,
    onOpen: onSpriteOpen,
    onOpenChange: onSpriteOpenChange,
  } = useDisclosure();

  // 詳細(任意)。開催日は記録作成ページと同じ DatePicker(CalendarDate)で全種別共通に扱う。
  const [eventType, setEventType] = useState<EventType>("unofficial");
  const [eventDate, setEventDate] = useState<CalendarDate>(today(JST_TIME_ZONE));
  const [eventTitle, setEventTitle] = useState("");
  const [officialEventId, setOfficialEventId] = useState<number | null>(null);
  /*
   * 選んだ公式イベントから決まるレギュレーション(エクストラバトルの日はエクストラ)。
   * クイック作成には選択UIが無いため、イベントから既定値を決めて記録に載せる
   * (記録の詳細ページで後から変えられる)。
   */
  const [officialEventRegulationId, setOfficialEventRegulationId] =
    useState<number>(DEFAULT_REGULATION_ID);
  const [tonamelEventId, setTonamelEventId] = useState("");
  const [tonamelValid, setTonamelValid] = useState(false);

  /*
   * 開催日を変える。開催日が変わるとその日の公式イベント候補も変わるため、選択を解除する。
   *
   * 開催日は全種別で共通なので、Tonamel の日付欄もここを通すこと。以前は Tonamel の日付欄だけ
   * setEventDate を直接呼んでいて、公式イベントを選んだあと Tonamel で日付を変えて戻ると、
   * 選択欄は空欄に見えるのに選択が残り、別の日の公式イベントの記録が保存できた。
   */
  function changeEventDate(value: CalendarDate | null) {
    setEventDate(value == null ? today(JST_TIME_ZONE) : value);
    setOfficialEventId(null);
    setOfficialEventRegulationId(DEFAULT_REGULATION_ID);
  }

  const [yourPrizeCards, setYourPrizeCards] = useState(0);
  const [opponentsPrizeCards, setOpponentsPrizeCards] = useState(0);
  const [memo, setMemo] = useState("");
  const memoRef = useRef<HTMLTextAreaElement>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  /*
   * 途中まで保存できたぶん。
   *
   * 保存は 自由形式イベント → 記録 → 対戦 の順に、別々の要求で行う。途中で失敗すると前の段だけが残り、
   * もう一度押したときに最初からやり直すと、対戦の無い記録や、どの記録からも参照されない
   * 自由形式イベントがもう 1 件できる(通信が切れた・デプロイ中に当たった、などで起きる)。
   * 同じ内容でやり直すときは、できているぶんを使い回して続きから行う。
   *
   * key は、その段を作るのに使った入力。入力を変えてからやり直したときは一致しないので使い回さない
   * (前のぶんは残るが、内容の違う記録に対戦を付けてしまうよりよい)。
   */
  const savedPartsRef = useRef<{
    unofficialEvent?: { key: string; id: string };
    record?: { key: string; record: RecordCreateResponseType };
  }>({});

  // --- 相手のデッキの履歴候補 ---
  // 自分の過去マッチ(頻度順)。無ければ全体の直近マッチをダミー候補にする。
  const { data: candidates } = useSWR<OpponentDeckCandidatesGetResponseType>(
    userId ? `/api/matches/opponent_deck_candidates?limit=${MAX_OPPONENT_DECK_CANDIDATES}` : null,
    fetchOpponentDeckCandidates,
  );

  // 使用デッキの選択肢。既にデッキを作成しているユーザーは、ここから選んで記録できる。
  // 選択中デッキのスプライト・デッキ名もこの一覧から引く(単体取得の往復を増やさない)。
  // サーバー側で取得済み(initialDecks)なら初回描画からデッキ候補を出し、裏で最新化する。
  // 取得できていなければ従来どおりクライアントで取りに行く。
  const { data: decks, isLoading: isDecksLoading } = useSWR<DeckData[]>(
    `/api/decks/all`,
    fetchDecks,
    { revalidateOnFocus: false, fallbackData: initialDecks },
  );
  const deckOptions = decks ?? [];
  const selectedDeck = selectedDeckId
    ? (deckOptions.find((d) => d.id === selectedDeckId) ?? null)
    : null;
  // 一覧の取得中や、一覧に無いデッキ(アーカイブ済みなど)をクエリで渡された場合は、
  // クイックスタートから受け取ったデッキ名で表示を埋める。
  const selectedDeckName = selectedDeck?.name || deckName;
  const selectedDeckSprites = selectedDeck?.pokemon_sprites ?? [];
  // 表示に使う候補。自身の履歴を先頭に、不足分を他ユーザの候補で埋めたものを上流が返す
  // (併合・重複排除・期間の絞り込み・出現回数の集計はすべて上流で済んでいる)
  const activeCandidates = useMemo<DeckHistory[]>(
    () => toDeckHistories(candidates?.data),
    [candidates],
  );
  const isCandidatesLoading = candidates === undefined;
  const filteredHistories = useMemo(() => {
    if (!opponentsDeckInfo.trim()) return activeCandidates;
    const query = toKatakana(opponentsDeckInfo.toLowerCase());
    return activeCandidates.filter((h) =>
      toKatakana(h.deckInfo.toLowerCase()).includes(query),
    );
  }, [opponentsDeckInfo, activeCandidates]);

  // 上限を超えたままではAPIが400を返すため、記録ボタンを押せないようにする
  const isOpponentsDeckInfoTooLong = exceedsTextLength(
    opponentsDeckInfo,
    MAX_OPPONENTS_DECK_INFO_LENGTH,
  );
  const isEventTitleTooLong = exceedsTextLength(eventTitle, MAX_EVENT_TITLE_LENGTH);

  // イベント名に公式イベントのキーワード(ジムバトル等)が含まれ、かつ その開催日に
  // 該当する公式イベントが実在するときだけ、種別を「公式イベント」へ切り替えられることを
  // 伝えて誘導する。自由形式を選んでいる間だけ判定する(他種別では入力欄自体が無い)。
  const eventTitleOfficialKeyword = useOfficialEventGuide(
    eventTitle,
    calendarDateToYmd(eventDate),
    eventType === "unofficial",
  );

  // 必須項目がそろったか(canSubmit から送信中を除いたもの)。
  // フォームのどこで止まったかの計測にも使う(hooks/useRecordFormSteps)
  const isRequiredFilled =
    // 開催日の年を打ち直している途中(3 桁以下など)は押せない(utils/eventDate の isRecordableEventDate)
    isRecordableEventDate(eventDate) &&
    opponentsDeckInfo.trim() !== "" &&
    !isOpponentsDeckInfoTooLong &&
    !isEventTitleTooLong &&
    goFirst !== null &&
    victory !== null &&
    (eventType === "unofficial" ||
      (eventType === "official" && officialEventId !== null) ||
      (eventType === "tonamel" && tonamelEventId.trim() !== "" && tonamelValid));
  const canSubmit = isRequiredFilled && !isSubmitting;
  useRecordFormSteps({ filled: isRequiredFilled, hasDeck: selectedDeckId !== "" });

  // 使用デッキの選択。選択中のデッキをもう一度押すと解除する(相手のデッキの候補と同じ操作感)。
  // デッキコードは選んだデッキの最新版を使う(バージョンの選択は記録の詳細ページで行える)。
  function selectDeck(deck: DeckData | null) {
    const next = deck && deck.id !== selectedDeckId ? deck : null;
    setSelectedDeckId(next?.id ?? "");
    setSelectedDeckCodeId(next?.latest_deck_code?.id ?? "");
    sendGAEvent("event", "quick_record_deck_select", { selected: next !== null });
  }

  function selectHistory(history: DeckHistory) {
    const isSelected =
      opponentsDeckInfo === history.deckInfo &&
      pokemonSprite1?.id === (history.sprite1?.id ?? undefined) &&
      pokemonSprite2?.id === (history.sprite2?.id ?? undefined);
    if (isSelected) {
      setOpponentsDeckInfo("");
      setPokemonSprite1(null);
      setPokemonSprite2(null);
    } else {
      setOpponentsDeckInfo(history.deckInfo);
      setPokemonSprite1(history.sprite1);
      setPokemonSprite2(history.sprite2);
    }
  }

  async function handleSubmit() {
    if (!canSubmit || submittingRef.current) return;
    if (goFirst === null || victory === null) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    markRecordFormSubmitted();

    const toastId = addToast({
      title: "記録作成中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    // 開催日は全種別とも DatePicker(CalendarDate)由来。
    const eventDateISO = `${calendarDateToYmd(eventDate)}T00:00:00Z`;

    // 記録を作るのに使う入力。同じ内容でのやり直しかどうかを、これで見分ける
    const recordKey = JSON.stringify({
      eventType,
      officialEventId: eventType === "official" ? officialEventId : null,
      officialEventRegulationId: eventType === "official" ? officialEventRegulationId : null,
      tonamelEventId: eventType === "tonamel" ? tonamelEventId.trim() : "",
      eventTitle: eventType === "unofficial" ? eventTitle.trim() : "",
      eventDateISO,
      selectedDeckId,
      selectedDeckCodeId,
    });

    // 記録と対戦の両方が保存できたときの記録ID。このあとの後処理で例外が出ても、失敗とは扱わない
    let savedRecordId: string | null = null;

    try {
      // 1. 記録を作成する。公式は official_event_id、Tonamelは tonamel_event_id、
      //    自由形式は先に自由形式イベントを作ってから紐づける。
      //    前回の失敗で同じ内容の記録を作ってあれば、作り直さずそれに対戦を付ける(savedPartsRef)。
      let record: RecordCreateResponseType;

      if (savedPartsRef.current.record?.key === recordKey) {
        record = savedPartsRef.current.record.record;
      } else {
        let recordReq: RecordCreateRequestType;
        if (eventType === "official" && officialEventId !== null) {
          recordReq = {
            official_event_id: officialEventId,
            tonamel_event_id: "",
            friend_id: "",
            deck_id: selectedDeckId,
            deck_code_id: selectedDeckCodeId,
            private_flg: true,
            ignore_stats_flg: false,
            regulation_id: officialEventRegulationId,
            tcg_meister_url: "",
            memo: "",
            event_date: eventDateISO,
            unofficial_event_id: "",
            // タグは大会順位のように結果が出てから付けるものが多いため、
            // 作成時は空にして記録詳細から付けてもらう。
            tag_ids: [],
          };
        } else if (eventType === "tonamel") {
          recordReq = {
            official_event_id: 0,
            tonamel_event_id: tonamelEventId.trim(),
            friend_id: "",
            deck_id: selectedDeckId,
            deck_code_id: selectedDeckCodeId,
            private_flg: true,
            ignore_stats_flg: false,
            regulation_id: DEFAULT_REGULATION_ID,
            tcg_meister_url: "",
            memo: "",
            event_date: eventDateISO,
            unofficial_event_id: "",
            // タグは大会順位のように結果が出てから付けるものが多いため、
            // 作成時は空にして記録詳細から付けてもらう。
            tag_ids: [],
          };
        } else {
          const unofficialEventReq: UnofficialEventCreateRequestType = {
            title: eventTitle.trim() || "対戦記録",
            date: eventDateISO,
          };
          // 前回の失敗で同じ内容の自由形式イベントを作ってあれば、それを使う
          const eventKey = JSON.stringify(unofficialEventReq);
          let unofficialEventId =
            savedPartsRef.current.unofficialEvent?.key === eventKey
              ? savedPartsRef.current.unofficialEvent.id
              : "";

          if (!unofficialEventId) {
            const eventRes = await fetch("/api/unofficial_events", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(unofficialEventReq),
            });
            if (!eventRes.ok) {
              throw new Error(await httpErrorMessage(eventRes));
            }
            const unofficialEvent: UnofficialEventCreateResponseType = await eventRes.json();
            unofficialEventId = unofficialEvent.id;
            savedPartsRef.current.unofficialEvent = { key: eventKey, id: unofficialEventId };
          }
          recordReq = {
            official_event_id: 0,
            tonamel_event_id: "",
            friend_id: "",
            deck_id: selectedDeckId,
            deck_code_id: selectedDeckCodeId,
            private_flg: true,
            ignore_stats_flg: false,
            regulation_id: DEFAULT_REGULATION_ID,
            tcg_meister_url: "",
            memo: "",
            event_date: eventDateISO,
            unofficial_event_id: unofficialEventId,
            // タグは大会順位のように結果が出てから付けるものが多いため、
            // 作成時は空にして記録詳細から付けてもらう。
            tag_ids: [],
          };
        }

        const recordRes = await fetch("/api/records", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(recordReq),
        });
        if (!recordRes.ok) {
          throw new Error(await httpErrorMessage(recordRes));
        }
        record = await recordRes.json();
        // 自由形式イベントはこの記録に紐づいたので、覚えておくのは記録だけでよい
        savedPartsRef.current = { record: { key: recordKey, record } };
        forgetRecordLists();
      }

      // 2. 記録に紐づく対戦を1件作成する(BO1)。
      //    サイド数などの隠し項目は既定値、勝敗・先後・相手のデッキ・スプライトをユーザー入力から反映する。
      const pokemonSprites: MatchPokemonSpriteType[] = [];
      if (pokemonSprite1) pokemonSprites.push({ id: pokemonSprite1.id, position: 1 });
      if (pokemonSprite2) pokemonSprites.push({ id: pokemonSprite2.id, position: 2 });

      const matchReq: MatchCreateRequestType = {
        record_id: record.id,
        deck_id: record.deck_id,
        deck_code_id: record.deck_code_id,
        opponents_user_id: "",
        bo3_flg: false,
        group_match_flg: false,
        qualifying_round_flg: false,
        final_tournament_flg: false,
        default_victory_flg: false,
        default_defeat_flg: false,
        victory_flg: victory,
        draw_flg: false,
        group_match_victory_flg: false,
        opponents_deck_info: opponentsDeckInfo.trim(),
        memo: memo,
        games: [
          {
            go_first: goFirst,
            winnging_flg: victory,
            your_prize_cards: yourPrizeCards,
            opponents_prize_cards: opponentsPrizeCards,
            memo: "",
          },
        ],
        pokemon_sprites: pokemonSprites,
        tag_ids: [],
      };
      const matchRes = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(matchReq),
      });
      if (!matchRes.ok) {
        throw new Error(await httpErrorMessage(matchRes));
      }

      // 記録と対戦がそろった。ここから先で失敗しても、もう一度押して作り直させない
      savedRecordId = record.id;
      // 遷移先の骨格を、この記録の形と対戦の件数(このフォームは必ず1件)に合わせる
      rememberRecordShape(record);
      rememberRecordMatchCount(record.id, 1);
      // 過去の日付で作った記録には「次はどこで対戦する？」が出ることがある
      preloadRecordNextGymPrompt(record);
      savedPartsRef.current = {};

      if (toastId) closeToast(toastId);

      sendGAEvent("event", "quick_record_saved", {
        with_deck: selectedDeckId !== "",
        event_type: eventType,
      });
      // 導線を問わない記録作成のベースライン計測(RecordCreate 側と対になる)。
      // quick_record_saved は簡素化フォーム(施策A-3)の効果測定用として別に残している。
      sendGAEvent("event", "record_created", {
        entry_point: "quick",
        event_type: eventType,
        with_deck: selectedDeckId !== "",
      });
      triggerNotificationsRefresh();
      // 作ったばかりの記録が「記録中」になる。画面下のバーにすぐ出す
      refreshRecordingNow();
      // 使用デッキのきずなLv.が動く(記録と対戦の分)
      refreshKizuna();
      // 価値を体験した直後に通知の許諾を求める(遷移先で PushPermissionPrompt が出す)
      markRecordCreatedForPushPrompt();

      // 施策E-1: 現在の対戦環境で、使用デッキがこの相手のデッキに何勝何敗かを記録直後に返す。
      // 使用デッキ未選択・相手のスプライト無し・無効時は従来どおり成功トースト＋記録詳細へ即遷移する。
      // 「詳細」で開催日を現在の対戦環境より前にした遡り記録でも出さない(今の環境の数字に入らないため)。
      const matchup = envReturnEnabled
        ? await fetchOpponentMatchup({
            userId: record.user_id || userId,
            deckId: record.deck_id,
            regulationId: record.regulation_id,
            eventDate: eventDateISO,
            sprites: pokemonSprites,
          })
        : null;

      // 保存も環境判定も完了。全画面ローディングオーバーレイ(z-9999)をここで畳んでから
      // 分岐する。畳む前にリターンのシートを開くと、オーバーレイがシートに被ってしまうため
      // (finally での解除では「シートを開く」より後になり一瞬かぶる)。
      submittingRef.current = false;
      setIsSubmitting(false);

      if (matchup) {
        // リターンのシート自身が「記録できました」を伝えるため、成功トーストは出さない。
        setReturnData({
          recordId: record.id,
          opponentName: opponentsDeckInfo.trim(),
          opponentSprites: pokemonSprites,
          matchup,
          victory,
        });
        setReturnOpen(true);
        sendGAEvent("event", "env_return_impression", {
          matches: matchup.count,
          win_rate: matchup.winRate ?? -1,
          victory,
        });
      } else {
        // モーダルを出さずに記録詳細ページへ遷移する場合も、遷移中はオーバーレイで操作をブロックする。
        // (前段で isSubmitting=false にしているが、同一レンダーで isNavigating=true になるため
        //  (isSubmitting || isNavigating) のオーバーレイは途切れない)
        addToast({
          title: "記録作成完了",
          description: "最初の1件を記録しました",
          color: "success",
          timeout: 3000,
        });
        setIsNavigating(true);
        router.push("/records/" + record.id);
      }
    } catch (error) {
      console.error(error);

      /*
       * 記録と対戦は保存できていて、そのあとの後処理(計測・環境の取得など)で例外が出た場合。
       * 失敗と出すと、もう一度押されて同じ記録と対戦が二重にできる。保存は済んでいるので、
       * 成功として記録の画面へ進む。
       */
      if (savedRecordId) {
        if (toastId) closeToast(toastId);
        addToast({
          title: "記録作成完了",
          description: "最初の1件を記録しました",
          color: "success",
          timeout: 3000,
        });
        submittingRef.current = false;
        setIsSubmitting(false);
        setIsNavigating(true);
        router.push("/records/" + savedRecordId);
        return;
      }

      const errorMessage =
        errorMessageOf(error);

      if (toastId) closeToast(toastId);
      addToast({
        title: "記録作成失敗",
        description: (
          <>
            記録の作成に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  // リターンから「記録を見る」→ 詳細ページへ。
  function handleReturnViewRecord() {
    if (returnData) {
      sendGAEvent("event", "env_return_cta_click", {
        action: "view_record",
        matches: returnData.matchup.count,
      });
      const id = returnData.recordId;
      setReturnOpen(false);
      setIsNavigating(true);
      router.push("/records/" + id);
    }
  }

  // リターンから「続けて対戦結果を追加する」→ 記録詳細ページへ遷移する(「記録を見る」と同じ着地点)。
  // 詳細ページで、この記録に対戦結果(対戦)を追加していける。
  function handleReturnRecordAgain() {
    if (returnData) {
      sendGAEvent("event", "env_return_cta_click", {
        action: "add_match",
        matches: returnData.matchup.count,
      });
      const id = returnData.recordId;
      setReturnOpen(false);
      setIsNavigating(true);
      router.push("/records/" + id);
    }
  }

  return (
    // 横の余白はページ全体(main)の 8px だけにし、カード・詳細の枠の内側も左右 12px に詰める。
    // 枠が二重(カードの中に詳細のカード)で、スマホでは入力欄が狭くなっていたため(12/22)
    <div className="max-w-3xl mx-auto w-full py-3">
      <Card className="shadow-md">
        <CardBody className="px-3 py-4 flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <h1 className="text-lg font-bold">1戦目を記録しよう</h1>
            <p className="text-sm text-default-500">
              相手のデッキ名・先攻/後攻・勝敗だけで
              <br />
              作成できます。
            </p>
          </div>

          {/*
            使用デッキ(任意)。クイックスタート(A-2)から来た場合は選択済みの状態で開き、
            先にデッキだけ作っていたユーザーはここで自分のデッキを選んで記録できる。
            デッキが1つも無く、引き継ぎも無いときは何も出さない(必須項目を増やさない)。

            一覧の取得中は、デッキがあると分かっている場合(クイックスタートからの引き継ぎ)
            だけ枠を出す。デッキを持たないユーザーにも読み込み中のスケルトンを見せると、
            結局消える欄がちらついてしまうため、取得が終わってから出す。
          */}
          {(deckOptions.length > 0 || selectedDeckId) && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-default-700">
                使用デッキ
                <span className="text-tiny text-default-400 ml-1">（任意）</span>
              </span>

              {/* 選択中のデッキ。記録情報モーダルの使用デッキ(KizunaDeckSprites・size48・
                  2枠gap-0)に合わせる。デッキの情報がまだ無い(一覧の取得待ち)ときだけ、
                  同寸(48px×2)のスケルトンを出す。 */}
              {selectedDeckId && (
                <div className="flex items-center gap-3 rounded-xl border border-success-200 bg-success-50 px-3 py-2.5">
                  {!selectedDeck && isDecksLoading ? (
                    <div className="flex items-center gap-0 shrink-0">
                      <Skeleton className="w-12 h-12 rounded-lg" />
                      <Skeleton className="w-12 h-12 rounded-lg" />
                    </div>
                  ) : (
                    <KizunaDeckSprites sprites={selectedDeckSprites} size={48} />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">
                      {selectedDeckName || "選択済みのデッキ"}
                    </p>
                    <p className="text-xs text-success-600 font-bold">
                      使用デッキ・選択済み
                    </p>
                  </div>
                </div>
              )}

              {/* デッキの選択候補(相手のデッキの候補行と同じ操作感・見た目に揃える)。
                  一覧が手元にあるなら常にそれを描く。SWR は初期データ(fallbackData)を
                  持っていても isLoading を立てるため、ロード判定を先に見るとサーバー描画が
                  スケルトンになってしまう。スケルトンは一覧がまだ無いときだけ。 */}
              {deckOptions.length === 0 && isDecksLoading ? (
                <HScrollRow className="flex gap-2 py-1">
                  {[...Array(3)].map((_, i) => (
                    <div
                      key={i}
                      className="shrink-0 w-24 rounded-xl border-2 border-default-200 bg-default-50 py-2 px-2 flex flex-col items-center gap-1"
                    >
                      <Skeleton className="w-full h-9 rounded-lg" />
                      <Skeleton className="w-full h-3 rounded-md" />
                    </div>
                  ))}
                </HScrollRow>
              ) : deckOptions.length > 0 ? (
                <HScrollRow className="flex gap-2 py-1">
                  {/* 「指定しない」= デッキ未指定。選択中のデッキをもう一度押しても解除できる。 */}
                  <button
                    type="button"
                    className={`shrink-0 flex flex-col items-center gap-1 py-2 px-2 rounded-xl border-2 w-24 transition-colors ${
                      selectedDeckId
                        ? "border-default-200 bg-default-50 active:bg-default-100"
                        : "border-primary bg-primary/10"
                    }`}
                    onClick={() => selectDeck(null)}
                  >
                    <div className="flex items-center justify-center w-full h-9">
                      <LuCircleSlash className="w-5 h-5 text-default-400" />
                    </div>
                    <span className="block w-full text-[0.625rem] leading-snug text-center truncate">
                      指定しない
                    </span>
                  </button>
                  {deckOptions.map((deck) => {
                    const isSelected = deck.id === selectedDeckId;
                    // お気に入りのデッキは一覧の先頭に並ぶ(サーバ側で並べ替え済み)。
                    // 先頭にあるだけでは理由が伝わらないため★を添える。
                    const isFavorited = isFavoritedDeck(deck);
                    return (
                      <button
                        key={deck.id}
                        type="button"
                        className={`shrink-0 flex flex-col items-center gap-1 py-2 px-2 rounded-xl border-2 w-24 transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/10"
                            : isFavorited
                              ? "border-amber-400/70 bg-amber-400/5 active:bg-amber-400/10"
                              : "border-default-200 bg-default-50 active:bg-default-100"
                        }`}
                        onClick={() => selectDeck(deck)}
                      >
                        <div className="flex items-end justify-center w-full h-9">
                          <PokemonSprite
                            id={getSpriteBySlot(deck.pokemon_sprites, 1)?.id}
                            size={36}
                          />
                          <PokemonSprite
                            id={getSpriteBySlot(deck.pokemon_sprites, 2)?.id}
                            size={36}
                          />
                        </div>
                        <span className="flex w-full items-center justify-center gap-0.5 text-[0.625rem] leading-snug">
                          {isFavorited && (
                            <LuStar
                              aria-label="お気に入り"
                              className="shrink-0 fill-current text-amber-500"
                            />
                          )}
                          <span className="min-w-0 truncate">{deck.name}</span>
                        </span>
                      </button>
                    );
                  })}
                </HScrollRow>
              ) : null}
            </div>
          )}

          {/* ① 相手のデッキ(必須) スプライト2枠 + 自由入力 + 履歴候補 */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-default-700">
              相手のデッキ<span className="text-danger ml-0.5">*</span>
            </span>
            {/* アイコン枠がタップできることに気づかれにくいため、常に案内を出す */}
            <span className="text-tiny text-default-400 -mt-1">
              アイコン枠をタップするとポケモンを選べます（任意）
            </span>
            <div className="flex items-center gap-1.5 w-full">
              <PokemonSpriteSelectButton
                sprite1={pokemonSprite1}
                sprite2={pokemonSprite2}
                onOpen={(slot) => {
                  setActiveSpriteSlot(slot);
                  onSpriteOpen();
                }}
              />
              <Input
                type="text"
                aria-label="相手のデッキ"
                placeholder={"例）" + (activeCandidates[0]?.deckInfo ?? "相手のデッキ名")}
                value={opponentsDeckInfo}
                onChange={(e) => setOpponentsDeckInfo(e.target.value)}
                isInvalid={isOpponentsDeckInfoTooLong}
                errorMessage={`${MAX_OPPONENTS_DECK_INFO_LENGTH}文字以内で入力してください`}
                // iOS はフォント16px未満の入力にフォーカスすると画面が拡大するため、
                // 入力文字を16px(text-base)にしてズームを防ぐ(既存の対処と同じ流儀)。
              />
            </div>

            {/* 履歴候補（入力でフィルタ） */}
            {isCandidatesLoading ? (
              <HScrollRow className="flex gap-2 py-1">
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
              <HScrollRow className="flex gap-2 py-1">
                {filteredHistories.length > 0 ? (
                  filteredHistories.map((history, index) => {
                    const isSelected =
                      opponentsDeckInfo === history.deckInfo &&
                      pokemonSprite1?.id === (history.sprite1?.id ?? undefined) &&
                      pokemonSprite2?.id === (history.sprite2?.id ?? undefined);
                    return (
                      <button
                        key={index}
                        type="button"
                        className={`shrink-0 flex flex-col items-center gap-1 py-2 px-2 rounded-xl border-2 w-24 transition-colors ${
                          isSelected
                            ? "border-primary bg-primary/10"
                            : "border-default-200 bg-default-50 active:bg-default-100"
                        }`}
                        onClick={() => selectHistory(history)}
                      >
                        <div className="flex items-end justify-center w-full h-9">
                          <PokemonSprite id={history.sprite1?.id} size={36} />
                          <PokemonSprite id={history.sprite2?.id} size={36} />
                        </div>
                        <span className="block w-full text-[0.625rem] leading-snug text-center truncate">
                          {history.deckInfo}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="shrink-0 flex flex-col items-center gap-1 py-2 px-2 rounded-xl border-2 w-24 border-default-200 bg-default-50 opacity-40">
                    <div className="flex items-end justify-center w-full h-9">
                      <PokemonSprite size={36} />
                    </div>
                    <span className="text-[0.625rem] leading-snug w-full text-center">
                      候補なし
                    </span>
                  </div>
                )}
              </HScrollRow>
            ) : null}
          </div>

          {/* ② 先攻 / 後攻(必須) */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-default-700">
              先攻 / 後攻<span className="text-danger ml-0.5">*</span>
            </span>
            <ChoiceButtonGroup
              value={goFirst}
              onChange={setGoFirst}
              options={[
                { value: true, label: "先攻", color: "secondary" },
                { value: false, label: "後攻", color: "secondary" },
              ]}
            />
          </div>

          {/* ③ 勝ち / 負け(必須) */}
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-default-700">
              勝ち / 負け<span className="text-danger ml-0.5">*</span>
            </span>
            <ChoiceButtonGroup
              value={victory}
              onChange={setVictory}
              options={[
                { value: true, label: "勝ち", color: "success" },
                { value: false, label: "負け", color: "danger" },
              ]}
            />
          </div>

          {/* 詳細(任意)。アコーディオンだと分かるよう splitted のカード＋開閉インジケータで表示 */}
          <Accordion variant="splitted" className="px-0">
            <AccordionItem
              key="detail"
              aria-label="詳細を追加"
              motionProps={ACCORDION_MOTION_PROPS}
              startContent={<LuSlidersHorizontal className="w-5 h-5 text-primary" />}
              title={<span className="text-sm font-bold">詳細を追加</span>}
              subtitle={
                <span className="text-xs text-default-400">
                  イベント種別・サイド数・メモ（任意）
                </span>
              }
              classNames={{
                base: "px-3 shadow-sm border border-default-200",
                trigger: "py-3",
              }}
            >
              <div className="flex flex-col gap-4 pb-2">
                {/* イベント種別 */}
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium text-default-700">
                    イベント種別
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      fullWidth
                      size="sm"
                      radius="lg"
                      color={eventType === "official" ? "primary" : "default"}
                      variant={eventType === "official" ? "solid" : "bordered"}
                      className="font-bold"
                      onPress={() => setEventType("official")}
                    >
                      公式イベント
                    </Button>
                    <Button
                      fullWidth
                      size="sm"
                      radius="lg"
                      color={eventType === "tonamel" ? "primary" : "default"}
                      variant={eventType === "tonamel" ? "solid" : "bordered"}
                      className="font-bold"
                      onPress={() => setEventType("tonamel")}
                    >
                      Tonamel
                    </Button>
                    <Button
                      fullWidth
                      size="sm"
                      radius="lg"
                      color={eventType === "unofficial" ? "primary" : "default"}
                      variant={eventType === "unofficial" ? "solid" : "bordered"}
                      className="font-bold"
                      onPress={() => setEventType("unofficial")}
                    >
                      自由形式
                    </Button>
                  </div>
                </div>

                {eventType === "tonamel" ? (
                  // Tonamelは記録作成ページと同等の入力(開催日DatePicker＋ID検証＋プレビュー)
                  <TonamelEventInput
                    date={eventDate}
                    onDateChange={changeEventDate}
                    eventId={tonamelEventId}
                    onEventIdChange={setTonamelEventId}
                    onValidityChange={setTonamelValid}
                  />
                ) : (
                  <>
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-medium text-default-700">
                        開催日<span className="text-danger ml-0.5">*</span>
                      </span>
                      {/* 記録作成ページと同じ DatePicker */}
                      <HydratedDatePicker
                        name="quick-record-event-date"
                        isRequired
                        aria-label="開催日"
                        radius="none"
                        size="sm"
                        firstDayOfWeek="sun"
                        value={eventDate}
                        onChange={changeEventDate}
                      />
                    </div>

                    {eventType === "official" ? (
                      // 公式イベント選択は記録作成ページと同等(WindowedSelect＋アイコン＋プレビュー)
                      <div className="flex flex-col gap-1">
                        <span className="text-sm font-medium text-default-700">
                          イベント<span className="text-danger ml-0.5">*</span>
                        </span>
                        <OfficialEventSelect
                          date={calendarDateToYmd(eventDate)}
                          selectedId={officialEventId}
                          onChange={(option) => {
                            setOfficialEventId(option?.id ?? null);
                            setOfficialEventRegulationId(
                              defaultRegulationIdForOfficialEvent(option),
                            );
                          }}
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <Input
                          type="text"
                          label="イベント名"
                          labelPlacement="outside"
                          placeholder="例）〇〇自主大会（未入力なら「対戦記録」）"
                          value={eventTitle}
                          onChange={(e) => setEventTitle(e.target.value)}
                          isInvalid={isEventTitleTooLong}
                          errorMessage={`イベント名は${MAX_EVENT_TITLE_LENGTH}文字以内で入力してください`}
                          // iOSズーム対策(入力を16pxに)
                        />

                        {eventTitleOfficialKeyword && (
                          <OfficialEventGuideNote
                            keyword={eventTitleOfficialKeyword}
                            onSelectOfficial={() => {
                              // 開催日は種別間で共有しているため、切り替えるだけで
                              // 入力済みの開催日の公式イベント候補から選べる
                              setEventType("official");
                              sendGAEvent("event", "official_event_guide_click", {
                                source: "quick_record",
                              });
                            }}
                          />
                        )}
                      </div>
                    )}
                  </>
                )}

                {/*
                  対戦結果の追加・編集のモーダルと同じステッパーで入力する。
                  320px の端末では詳細の枠の中に収まりきらない(4px はみ出す)ので、
                  メモのボタンと同じく枠の内側の余白 12px まで広げる
                */}
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-medium text-default-700">
                    サイド（取ったサイドの枚数）
                  </span>
                  <div className="-mx-3">
                    <PrizeCardsStepper
                      yourPrizeCards={yourPrizeCards}
                      opponentsPrizeCards={opponentsPrizeCards}
                      onYourChange={setYourPrizeCards}
                      onOpponentsChange={setOpponentsPrizeCards}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Textarea
                    ref={memoRef}
                    label="対戦メモ"
                    labelPlacement="outside"
                    placeholder={MATCH_MEMO_PLACEHOLDER}
                    minRows={MATCH_MEMO_MIN_ROWS}
                    value={memo}
                    onChange={(e) => setMemo(e.target.value)}
                    // iOSズーム対策(入力を16pxに)
                  />
                  {/* 詳細の枠(アコーディオン)の内側の余白 12px まで、ボタンの並びだけ広げる(2行に収めるため) */}
                  <MatchMemoChips
                    memo={memo}
                    onMemoChange={setMemo}
                    textareaRef={memoRef}
                    place="quick"
                    chipsClassName="-mx-3"
                  />
                </div>
              </div>
            </AccordionItem>
          </Accordion>

          <Button
            color="primary"
            size="lg"
            radius="full"
            startContent={<LuFilePen className="w-4 h-4" />}
            className="font-bold shadow-md"
            isDisabled={!canSubmit}
            isLoading={isSubmitting}
            onPress={handleSubmit}
          >
            この1戦を記録する
          </Button>
          {eventType === "official" && officialEventId === null && (
            <p className="text-xs text-warning text-center">
              対象の公式イベントを選択してください
            </p>
          )}
          {eventType === "tonamel" && (tonamelEventId.trim() === "" || !tonamelValid) && (
            <p className="text-xs text-warning text-center">
              有効なTonamelイベントIDを入力してください
            </p>
          )}
          <p className="text-xs text-default-400 text-center">
            サイド数などはあとから記録の詳細ページで変更できます
          </p>
        </CardBody>
      </Card>

      {/*
        保存中、およびリターンから記録詳細ページへ遷移する間は、全画面オーバーレイで
        操作をブロックする(保存は完了/失敗まで、遷移はページ離脱=アンマウントまで解除しない)。
        fixed inset-0 が画面全体のポインタ操作を受け止めるため、下の入力に触れられなくなる。
      */}
      {(isSubmitting || isNavigating) &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{ zIndex: 9999 }}
            className="fixed inset-0 flex items-center justify-center bg-background/70"
          >
            <Spinner size="lg" />
          </div>,
          document.body,
        )}

      <PokemonSpriteModal
        pokemonSprite1={pokemonSprite1}
        setPokemonSprite1={setPokemonSprite1}
        pokemonSprite2={pokemonSprite2}
        setPokemonSprite2={setPokemonSprite2}
        isOpen={isSpriteOpen}
        onOpenChange={onSpriteOpenChange}
        initialActiveSlot={activeSpriteSlot}
      />

      {/* 施策E-1: 記録直後の環境リターン(現在の対戦環境での使用デッキ対この相手の勝率) */}
      {returnData && (
        <EnvironmentReturnModal
          isOpen={returnOpen}
          savedLabel="記録できました"
          opponentName={returnData.opponentName}
          opponentSprites={returnData.opponentSprites}
          matchup={returnData.matchup}
          victory={returnData.victory}
          primaryCta={{ label: "記録を見る", onPress: handleReturnViewRecord }}
          secondaryCta={{
            label: "続けて対戦結果を追加する",
            onPress: handleReturnRecordAgain,
          }}
        />
      )}
    </div>
  );
}

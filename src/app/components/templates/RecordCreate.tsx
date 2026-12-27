"use client";

import { useState } from "react";
import { useEffect } from "react";
import { useMemo } from "react";

import { useRef } from "react";

import useSWR from "swr";

import { today, parseDate } from "@internationalized/date";

import { CalendarDate } from "@internationalized/date";

import { Tabs, Tab } from "@heroui/react";
import HydratedDatePicker from "@app/components/molecules/HydratedDatePicker";
import { Input } from "@heroui/react";
import { Switch } from "@heroui/react";
import {
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
} from "@heroui/react";
import { Spinner } from "@heroui/spinner";

import { LuStar } from "react-icons/lu";

import { CgSearch } from "react-icons/cg";

import Select, { components } from "react-select";
import { Modal } from "@app/components/atoms/AppModal";
import DeckSprites from "@app/components/molecules/DeckSprites";
import {
  reactSelectControlStyle,
  reactSelectTheme,
} from "@app/components/molecules/Select/reactSelectStyles";
import { useTonamelEventCheck } from "@app/hooks/useTonamelEventCheck";
import { DECK_OPTIONS_SWR_KEY } from "@app/utils/deckOptionsClient";
import { deckOptionDateLabel } from "@app/utils/deckOptions";
import { matchesNameOrSprites } from "@app/utils/searchText";
import { usePokemonSpriteNames } from "@app/hooks/usePokemonSpriteNames";
import { forgetRecordLists } from "@app/utils/recordListShape";
import { rememberRecordIfUnknown, rememberRecordShape } from "@app/utils/recordSkeletonHint";
import { MatchNextTryType } from "@app/types/match_next_try";
import { fetchNextTries, nextTriesQuery, showsNextTries } from "@app/utils/nextTries";
import {
  TONAMEL_EVENT_INVALID_MESSAGE,
  TONAMEL_EVENT_UNAVAILABLE_MESSAGE,
} from "@app/utils/tonamelEvent";
import { Image } from "@heroui/react";
import { Button } from "@heroui/react";
import { Skeleton } from "@heroui/react";
import { addToast, closeToast } from "@heroui/react";

import { useRouter } from "next/navigation";
import { sendGAEvent } from "@next/third-parties/google";

import { useReopenFlagsOnBack } from "@app/hooks/useReopenFlagsOnBack";
import { DECK_MODAL_REOPEN_KEYS } from "@app/utils/deckModalReopen";

import StepLabel, { RequiredBadge } from "@app/components/molecules/StepLabel";
import RegulationSegmentedControl from "@app/components/molecules/RegulationSegmentedControl";
import OfficialEventGuideNote from "@app/components/molecules/OfficialEventGuideNote";

import OfficialEventSelect from "@app/components/organisms/Record/OfficialEventSelect";
import { OfficialEventOption } from "@app/components/organisms/Record/officialEventOption";
import { defaultRegulationIdForRecordForm } from "@app/components/organisms/Record/officialEventHelpers";
import { triggerNotificationsRefresh } from "@app/utils/notificationEvents";
import { refreshRecordingNow } from "@app/utils/recordingNowClient";
import { refreshKizuna } from "@app/utils/kizunaClient";
import { markRecordCreatedForPushPrompt } from "@app/utils/pushPrompt";
import {
  JST_TIME_ZONE,
  formatJSTDateWithWeekday,
  toJSTDateString,
  todayJSTDateString,
} from "@app/utils/date";
import { calendarDateToYmd, isRecordableEventDate } from "@app/utils/eventDate";
import { toOfficialEventDateKey } from "@app/utils/officialEventList";
import { katakanaToHiragana } from "@app/utils/kana";
import {
  scrollIntoViewAfterKeyboard,
  scrollToPageTopAfterKeyboard,
} from "@app/utils/keyboard";
import { deckImageUrl } from "@app/utils/deckImage";
import { MAX_EVENT_TITLE_LENGTH, exceedsTextLength } from "@app/utils/textLength";
import { useOfficialEventGuide } from "@app/hooks/useOfficialEventGuide";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import { RecordCreateTab, parseRecordCreateTab } from "@app/utils/recordCreatePrefs";
import { writeRecordCreateSelectedTab } from "@app/utils/recordCreateSelectedTab";

import { RecordCreateOfficialEventType } from "@app/types/official_event";
import { DEFAULT_REGULATION_ID } from "@app/types/regulation";
import { DeckGetAllType, DeckData, isFavoritedDeck } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { deckSelectionSprites } from "@app/utils/deckSprite";
import { RecordCreateRequestType, RecordCreateResponseType } from "@app/types/record";
import {
  UnofficialEventCreateRequestType,
  UnofficialEventCreateResponseType,
} from "@app/types/unofficial_event";
import { HEADER_BAR } from "@app/utils/headerBar";
import { markRecordFormSubmitted, useRecordFormSteps } from "@app/hooks/useRecordFormSteps";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";

type DeckOption = {
  label: string;
  value: string;
  id: string;
  created_at: string;
  // 選択肢の行に出す日付(「最終使用：…」か「登録日：…」。並びの基準と同じ日)
  date_label: string;
  name: string;
  private_flg: boolean;
  latest_deck_code: DeckCodeType;
  pokemon_sprites: DeckPokemonSpriteType[];
  // お気に入りのデッキ。一覧の先頭に置き、★を添えて見分けられるようにする。
  is_favorited: boolean;
};

type DeckCodeOption = {
  label: string;
  value: string;
  id: string;
  deck_id: string;
  created_at: string;
  code: string;
  private_code_flg: boolean;
  // このバージョンに設定したスプライト(未設定なら空＝デッキのスプライトで表示)
  pokemon_sprites: DeckPokemonSpriteType[];
};

/*
 * 作った記録の詳細ページに出る、前回の「次に試すこと」を先に取る。
 *
 * 骨格にもそのカードを出すためだけのもの。記録の作成と同時に始め、画面を移るのは待たせない
 * (間に合わなければ、カードは今までどおり届いてから出る)。取れなければ null。
 */
async function prefetchNextTries(
  record: RecordCreateRequestType,
): Promise<MatchNextTryType[] | null> {
  const target = { deckId: record.deck_id, eventDate: record.event_date };
  if (!showsNextTries(target, todayJSTDateString())) return [];

  return fetchNextTries(`/api/matches/next_tries?${nextTriesQuery(record.deck_id)}`).catch(
    () => null,
  );
}

async function fetcherForDeck(url: string) {
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  const ret: DeckGetAllType = await res.json();

  return ret;
}

async function fetcherForDeckCode(url: string) {
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  const ret: DeckCodeType[] = await res.json();

  return ret;
}

function convertToDeckOption(data: DeckData): DeckOption {
  const created_at = formatJSTDateWithWeekday(data.created_at);

  return {
    label: data.name + " - " + katakanaToHiragana(data.name),
    value: data.id,
    id: data.id,
    created_at: created_at,
    date_label: deckOptionDateLabel(data),
    name: data.name,
    private_flg: data.private_flg,
    latest_deck_code: data.latest_deck_code,
    pokemon_sprites: data.pokemon_sprites ?? [],
    is_favorited: isFavoritedDeck(data),
  };
}

// versionNumber: 作成日時の昇順で数えた通し番号（1が初回）。
// 一覧取得前で不明な場合は null を渡すと、後続の補正処理で更新される。
function convertToDeckCodeOption(
  data: DeckCodeType,
  versionNumber: number | null,
): DeckCodeOption {
  const created_at = formatJSTDateWithWeekday(data.created_at);

  return {
    label: versionNumber !== null ? String(versionNumber) : "",
    value: data.id,
    id: data.id,
    deck_id: data.deck_id,
    created_at: created_at,
    code: data.code,
    private_code_flg: data.private_code_flg,
    pokemon_sprites: data.pokemon_sprites ?? [],
  };
}


/*
 * お気に入りのデッキに添える★。
 *
 * デッキ選択の一覧はサーバ側(GET /decks/all)がお気に入りを先頭に並べて返す。
 * 先頭にあるだけでは「たまたま最近作ったデッキ」と区別がつかないため、
 * ★を添えて意図した並びであることが分かるようにする。
 */
function FavoriteStar() {
  return (
    <LuStar
      aria-label="お気に入り"
      className="shrink-0 fill-current text-sm text-amber-500"
    />
  );
}

/*
 * レギュレーション(使用可能なカードの範囲)の選択。公式/Tonamel/自由形式の3タブで同じUIを使う。
 * セグメント本体は記録詳細・戦績分析と共通のコンポーネント。
 */
function RegulationOption({
  regulationId,
  setRegulationId,
}: {
  regulationId: number;
  setRegulationId: (value: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1 pt-1">
      <StepLabel num={4}>レギュレーション</StepLabel>

      <RegulationSegmentedControl
        regulationId={regulationId}
        onChange={setRegulationId}
      />
    </div>
  );
}

/*
 * 「この記録を戦績集計に含めない」トグル。公式/Tonamel/自由形式の3タブで同じUIを使う。
 *
 * ON のときに警告文を「追加」すると、その分ブロックが伸びて直下の「記録を作成」ボタンが
 * 押し下げられてしまう（押そうとした瞬間にボタンが逃げる）。かといって OFF のときに
 * 空の場所を確保しておくと、今度は無駄な余白が残る。
 *
 * そこで警告文は行を増やさず、説明文と同じ場所を差し替える形で見せる。どちらの文言も
 * <br /> で明示的に2行へ揃えてあるため、ON/OFF でブロックの高さは変わらず余白も生じない。
 * 文言を変えるときは2行に収まる長さを保つこと（min-h-8 は折り返しが減った場合の保険）。
 */
function IgnoreStatsOption({
  ignoreStatsFlg,
  setIgnoreStatsFlg,
}: {
  ignoreStatsFlg: boolean;
  setIgnoreStatsFlg: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-1 pt-1">
      <StepLabel num={5}>集計オプション</StepLabel>

      <div
        className={`flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5 transition-colors ${
          ignoreStatsFlg
            ? "border-warning/40 bg-warning/10"
            : "border-divider bg-default-50"
        }`}
      >
        <div className="flex flex-col gap-0.5">
          <span
            className={`text-sm font-bold transition-colors ${
              ignoreStatsFlg ? "text-warning" : ""
            }`}
          >
            この記録を戦績集計に含めない
          </span>

          <span
            className={`min-h-8 text-tiny transition-colors ${
              ignoreStatsFlg ? "font-bold text-warning" : "text-default-500"
            }`}
          >
            {ignoreStatsFlg ? (
              <>
                ⚠ この記録は分析・集計の対象外です。
                <br />
                勝率・デッキ使用率などに反映されません。
              </>
            ) : (
              <>
                勝率・デッキ使用率・週次レポートなどの集計から
                <br />
                除外されます。
              </>
            )}
          </span>
        </div>
        <Switch
          name="record-create-ignore-stats"
          size="sm"
          isSelected={ignoreStatsFlg}
          onValueChange={setIgnoreStatsFlg}
          aria-label="戦績集計から除外する"
        />
      </div>
    </div>
  );
}

type Props = {
  deck_id: string;
  deck_code_id: string;
  /*
   * 開くタブ。サーバ(records/create/page.tsx)が URL の指定と cookie から確定させる。
   * ここで確定しているので、クライアントはタブが決まるのを待たずに描ける。
   */
  tab: RecordCreateTab;
  // 公式イベントの指定(Myジムのイベント詳細などからの遷移)。開催日を選択し、
  // その日の候補が届いたらこのイベントを選択済みにする。
  official_event_id?: string;
  // 指定された開催日("YYYY-MM-DD")。
  event_date?: string;
  /*
   * サーバ側で先読みした公式イベントの候補と、その開催日("YYYY-MM-DD")。
   *
   * 開催日は SWR のキーを組み立てるのに使う。利用者が別の日を選んだら
   * キーが変わり、この初期データは使われなくなる(その日を取り直す)。
   * 先読みに失敗した場合や、公式イベントタブ以外で開いた場合は undefined。
   */
  initial_official_event_date?: string;
  // サーバで先読みした候補。使うフィールドだけに絞ってある(types/official_event 参照)
  initial_official_events?: RecordCreateOfficialEventType[];
  /*
   * サーバ側で先読みした「使用デッキ」の選択肢。ブラウザから取りに行くと
   * 欄が後から現れる(ポップイン)ため、初回描画に間に合わせる。
   * 先読みに失敗した場合は undefined(クライアント側の取得に委ねる)。
   */
  initial_decks?: DeckGetAllType;
};

// URL で指定された開催日を CalendarDate にする。壊れた値や未指定は null
// (呼び出し側で今日にフォールバックする)。
function parsePresetDate(value?: string): CalendarDate | null {
  if (!value) return null;

  try {
    return parseDate(value);
  } catch {
    return null;
  }
}

// メニューを開いたとき、選択済みオプションがリストの先頭に来るようにスクロールする
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MenuListScrollToSelected = ({ innerRef, ...props }: any) => {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const hasValue: boolean = !!props.hasValue;

  // 選択なしの初回オープンでは、react-select が一瞬だけ下方向へスクロールする。
  // 補正前の誤った位置が描画されるとチラつくため、先頭へ揃え終わるまで非表示にする。
  // 選択ありの場合は流れるアニメーションを見せたいので、最初から表示しておく。
  const [hidden, setHidden] = useState(!hasValue);

  useEffect(() => {
    if (hasValue) {
      // 選択あり: レイアウト確定後に選択項目を先頭へ滑らかにスクロールする
      const timer = setTimeout(() => {
        const node = nodeRef.current;
        if (!node) return;
        const selected = node.querySelector(
          '[aria-selected="true"]',
        ) as HTMLElement | null;
        if (!selected) return;
        const nodeRect = node.getBoundingClientRect();
        const selectedRect = selected.getBoundingClientRect();
        const target = node.scrollTop + (selectedRect.top - nodeRect.top);
        node.scrollTo({ top: target, behavior: "smooth" });
      }, 80);
      return () => clearTimeout(timer);
    }

    // 選択なし: 非表示のまま毎フレーム先頭へ固定し続け、
    // react-select の位置計算が落ち着いてから表示する（チラつき防止）
    let rafId = 0;
    const start = typeof performance !== "undefined" ? performance.now() : Date.now();
    const loop = () => {
      const node = nodeRef.current;
      if (node) node.scrollTop = 0;
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      if (now - start < 80) {
        rafId = requestAnimationFrame(loop);
      } else {
        setHidden(false);
      }
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [hasValue]);

  return (
    <components.MenuList
      {...props}
      /* eslint-disable-next-line react-hooks/immutability --
         ref コールバックの中での ref 代入は React の正規の書き方で、render 中の
         書き換えではない(React が DOM の生成・破棄時に呼ぶ)。ルールが JSX の中に
         書かれたクロージャを render の一部と見なして誤検知している。 */
      innerRef={(node: HTMLDivElement | null) => {
        nodeRef.current = node;
        // react-select 内部の innerRef も維持する
        if (typeof innerRef === "function") innerRef(node);
        // eslint-disable-next-line react-hooks/immutability -- 上と同じ理由(ref コールバック内の代入)
        else if (innerRef) innerRef.current = node;
      }}
      innerProps={{
        ...props.innerProps,
        style: {
          ...(props.innerProps?.style ?? {}),
          visibility: hidden ? "hidden" : "visible",
        },
      }}
    />
  );
};

export default function TemplateRecordCreate({
  deck_id,
  deck_code_id,
  tab,
  official_event_id,
  event_date,
  initial_official_event_date,
  initial_official_events,
  initial_decks,
}: Props) {
  const router = useRouter();

  // デッキモーダルの「記録する」から遷移してきた場合、バック遷移で戻ったときだけ
  // デッキモーダルを開き直せるよう、再開フラグをこのページで預かる。
  useReopenFlagsOnBack(DECK_MODAL_REOPEN_KEYS);

  // react-select をダークモードに追従させるテーマ
  // サーバが確定させたタブで描き始める(recordCreatePrefs 参照)。
  // 復元をクライアントでやっていた頃と違い、確定を待つ間の骨格表示は要らない
  const [selectedTab, setSelectedTab] = useState<RecordCreateTab>(tab);

  // URL で名指しされた遷移も含め、開いたタブを次回の既定として覚えておく
  useEffect(() => {
    writeRecordCreateSelectedTab(tab);
  }, [tab]);

  const { isOpen, onOpen, onClose, onOpenChange } = useDisclosure();

  const [imageLoaded, setImageLoaded] = useState(false);
  // 記録を作成中(作成ボタンを押せなくする。失敗したら戻す)
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedDate, setSelectedDate] = useState<CalendarDate>(
    () => parsePresetDate(event_date) ?? today(JST_TIME_ZONE),
  );
  const [selectedOfficialEventOption, setSelectedOfficialEventOption] =
    useState<OfficialEventOption | null>(null);

  /*
   * URL で指定された公式イベント。候補が揃うまで選べないため、届いた時点で
   * 1度だけ選ぶ(その面倒は OfficialEventSelect が見る)。
   *
   * 選ばれたら 0 に戻す。タブを行き来すると選択欄ごと作り直される
   * (HeroUI のタブは選ばれていないパネルを破棄する)ので、指定を持ったままだと
   * 利用者の選び直しを上書きしてしまう。
   */
  const [presetOfficialEventId, setPresetOfficialEventId] = useState(
    Number(official_event_id) || 0,
  );

  const [tonamelEventId, setTonamelEventId] = useState<string>("");
  /*
   * Tonamel API での確認結果(入力中のIDのものだけ。未入力・確認中は前回の結果を出さない)。
   *
   * 入力欄を赤くするのは「実在しない」「確認できなかった」と分かったあとだけにする。
   * 未入力・確認中も赤くすると、サーバレンダリングされた HTML の時点で入力欄が赤くなり
   * 「無効なイベントIDです」の行(24px)が入り、ハイドレーション直後にその行が消えて
   * 下のブロックが跳ね上がる。
   *
   * 一方、作成ボタンを押せるのは「実在する」と確認できたときだけにする(isValidTonamelEvent)。
   * 以前は「無効と分かっていない」あいだ押せたので、IDを打ってすぐ押すと、確認が終わる前に
   * 実在しないイベントの記録を作れた(上流はIDの形しか見ない)。
   */
  const {
    isValid: isValidTonamelEvent,
    isInvalidInput: isInvalidTonamelEventId,
    isUnavailable: isTonamelEventUnavailable,
    title: tonamelEventTitle,
    image: tonamelEventImage,
  } = useTonamelEventCheck(tonamelEventId);
  // 入力欄の下にメッセージを出すか(実在しない、または確認できなかった)
  const showsTonamelEventError = isInvalidTonamelEventId || isTonamelEventUnavailable;
  const [tonamelEventDate, setTonamelEventDate] = useState<CalendarDate>(
    today(JST_TIME_ZONE),
  );

  // 自由形式イベント用の状態。ユーザが任意に開催日とイベント名を入力する
  const [unofficialEventDate, setUnofficialEventDate] = useState<CalendarDate>(
    today(JST_TIME_ZONE),
  );
  const [unofficialEventTitle, setUnofficialEventTitle] = useState<string>("");

  // この記録を戦績集計(勝率・デッキ使用率・週次レポートなど)から除外するかどうか。
  // タブ(公式/Tonamel/自由形式)を切り替えても保持される共通の設定として扱う。
  const [ignoreStatsFlg, setIgnoreStatsFlg] = useState<boolean>(false);

  // レギュレーションも集計オプションと同じく、タブを切り替えても保持される共通の設定。
  const [regulationId, setRegulationId] = useState<number>(DEFAULT_REGULATION_ID);
  // 利用者が自分でレギュレーションを選んだかどうか。選んだあとは公式イベントの
  // 既定値(エクストラバトルの日→エクストラ)で上書きしない。
  const [isRegulationChangedByUser, setIsRegulationChangedByUser] = useState(false);

  const [selectedDeckOption, setSelectedDeckOption] = useState<DeckOption | null>(null);
  const [selectedDeckCodeOption, setSelectedDeckCodeOption] =
    useState<DeckCodeOption | null>(null);
  const [imageLoadedForDeckCode, setImageLoadedForDeckCode] = useState(false);
  const [isDeckChangedByUser, setIsDeckChangedByUser] = useState(false);

  const deckSelectRef = useRef<HTMLDivElement | null>(null);
  const cancelDeckSelectScrollRef = useRef<(() => void) | null>(null);

  // 先読み(page.tsx)と同じ規則で開催日のキーを組む。ずれると先読みが使われない
  const officialEventDateKey = toOfficialEventDateKey(selectedDate);

  const {
    data: deckData,
    error: deckError,
    isLoading: deckLoading,
  } = useSWR<DeckGetAllType, Error>(DECK_OPTIONS_SWR_KEY, fetcherForDeck, {
    revalidateOnFocus: false,
    // 先読みぶんは初回描画に使い、裏で取り直す(公式イベントと違って1KB程度で、
    // 直前に作ったデッキが載っていないと選べないため)
    fallbackData: initial_decks,
  });

  // デッキ一覧の整形もデータ更新時のみ再計算する
  const deckOptions = useMemo<DeckOption[]>(
    () => (deckData ?? []).map(convertToDeckOption),
    [deckData],
  );

  /*
   * 使用デッキの検索。デッキ名か、アイコンのポケモン名のどれかに含まれれば当たる
   * (「ドラパ」と名付けたデッキも、アイコンがドラパルトなら「ドラパルト」で出る)。
   * ひらがな・カタカナ、全角・半角、大文字・小文字は区別しない。
   * ポケモン名の一覧は、選択欄を一度開いてから取る。届くまではデッキ名だけで探す
   */
  const [isDeckSelectOpened, setIsDeckSelectOpened] = useState(false);
  const deckSpriteNames = usePokemonSpriteNames(isDeckSelectOpened);
  const filterDeckOption = (option: { data: DeckOption }, input: string) =>
    matchesNameOrSprites(input, option.data.name, option.data.pokemon_sprites, deckSpriteNames);

  let deckOptionsMessage = "対象のデッキがありません";
  if (deckError) {
    deckOptionsMessage = "エラーが発生しました";
  } else if (deckLoading) {
    deckOptionsMessage = "検索中...";
  } else if (deckData?.length === 0) {
    deckOptionsMessage = "デッキがありません";
  }

  /*
   *
   * バージョン(デッキコード)選択のデータを取得
   *
   * 選択されたデッキが変更されるたびに実施される
   *
   */
  const {
    data: deckcodeData,
    error: deckcodeError,
    isLoading: deckcodeLoading,
  } = useSWR<DeckCodeType[], Error>(
    selectedDeckOption ? `/api/decks/${selectedDeckOption.id}/deckcodes` : null,
    fetcherForDeckCode,
    { revalidateOnFocus: false },
  );

  const deckcodeOptions = useMemo<DeckCodeOption[]>(
    () =>
      (deckcodeData ?? []).map((dc, index, arr) =>
        convertToDeckCodeOption(dc, arr.length - index),
      ),
    [deckcodeData],
  );

  // deck_code_id から単体取得した直後は通し番号が不明(label: "")のため、
  // 一覧(deckcodeOptions)が揃っていれば正しいバージョン番号で描く
  const selectedDeckCodeOptionLabeled =
    selectedDeckCodeOption && selectedDeckCodeOption.label === ""
      ? (deckcodeOptions.find((o) => o.id === selectedDeckCodeOption.id) ?? selectedDeckCodeOption)
      : selectedDeckCodeOption;

  /*
   * 選択欄に出すスプライト。記録には「選んだバージョンのスプライト(未設定ならデッキのもの)」が
   * 表示されるので、選んだ時点で同じ絵が見えるようにする。
   *   - バージョンの選択肢: そのバージョンのスプライト
   *   - 選択中のデッキ: 選んだバージョンのスプライト(バージョンを選ぶ前はデッキのもの)
   * デッキの選択肢の一覧(メニュー)は、デッキ自体のスプライトのままにする。
   */
  const versionSpritesOf = (option: DeckCodeOption) =>
    deckSelectionSprites(selectedDeckOption, option);
  const selectedDeckSprites = deckSelectionSprites(
    selectedDeckOption,
    selectedDeckCodeOptionLabeled,
  );

  let deckcodeOptionsMessage = "バージョンがありません";
  if (deckcodeError) {
    deckcodeOptionsMessage = "エラーが発生しました";
  } else if (deckcodeLoading) {
    deckcodeOptionsMessage = "検索中...";
  } else if (deckcodeData?.length === 0) {
    deckcodeOptionsMessage = "対象のデッキにバージョンがありません";
  }

  // デッキが選択されていてバージョンが存在するのに未選択の場合は作成不可
  const isDeckVersionInvalid =
    !!selectedDeckOption &&
    (deckcodeLoading || ((deckcodeData?.length ?? 0) > 0 && !selectedDeckCodeOption));

  // デッキを選択していてバージョンが存在する場合のみ、バージョンは必須となる
  const isDeckVersionRequired = !!selectedDeckOption && (deckcodeData?.length ?? 0) > 0;

  /*
    deck_idがある場合、deck_idのDeckを取得し、使用するデッキとして指定
    deck_code_idがある場合はそのバージョンを直接取得してセット（SWRキャッシュを迂回）
  */
  useEffect(() => {
    if (!deck_id) return;

    const setSelectedDeck = async () => {
      try {
        const res = await fetch(`/api/decks/${deck_id}`, {
          cache: "no-store",
          method: "GET",
          headers: {
            Accept: "application/json",
          },
        });

        if (!res.ok) {
          throw new Error("Failed to fetch");
        }

        const ret: DeckData = await res.json();
        setSelectedDeckOption(convertToDeckOption(ret));
        setImageLoaded(false);

        if (deck_code_id) {
          try {
            const codeRes = await fetch(`/api/deckcodes/${deck_code_id}`, {
              cache: "no-store",
              method: "GET",
              headers: {
                Accept: "application/json",
              },
            });

            if (!codeRes.ok) throw new Error("Failed to fetch deck code");

            const codeData: DeckCodeType = await codeRes.json();

            // 通し番号(バージョン)を求めるため、同じデッキの全バージョンを取得する
            let versionNumber: number | null = null;
            try {
              const list = await fetcherForDeckCode(
                `/api/decks/${codeData.deck_id}/deckcodes`,
              );
              const index = list.findIndex((dc) => dc.id === codeData.id);
              if (index !== -1) versionNumber = list.length - index;
            } catch (error) {
              console.error(error);
            }

            setSelectedDeckCodeOption(convertToDeckCodeOption(codeData, versionNumber));
            setImageLoadedForDeckCode(false);
          } catch (error) {
            // deck_code_id の取得に失敗した場合はSWRに任せる
            setIsDeckChangedByUser(true);
            console.error(error);
          }
        } else {
          setIsDeckChangedByUser(true);
        }

        return ret;
      } catch (error) {
        setSelectedDeckOption(null);
        setSelectedDeckCodeOption(null);
        console.error(error);
      }
    };

    setSelectedDeck();
  }, [deck_id, deck_code_id]);

  // 公式イベントは候補を選んでいれば作成できる
  const isDisabledCreateOfficialEventRecord = !selectedOfficialEventOption || isSubmitting;

  // Tonamelは開催日(常に既定値あり)と、実在を確認できたイベントIDが必須。デッキは任意のため必須にしない
  // 開催日の年を打ち直している途中(3 桁以下など)は押せない(utils/eventDate の isRecordableEventDate)
  const isDisabledCreateTonamelEventRecord =
    !isValidTonamelEvent || !isRecordableEventDate(tonamelEventDate) || isSubmitting;

  // 上限を超えたままではAPIが400を返すため、作成させない
  const isUnofficialEventTitleTooLong = exceedsTextLength(
    unofficialEventTitle,
    MAX_EVENT_TITLE_LENGTH,
  );

  // イベント名に公式イベントのキーワード(ジムバトル等)が含まれ、かつ その開催日に
  // 該当する公式イベントが実在するときだけ、公式イベントに紐づけられることを伝えて誘導する。
  // 自由形式タブを開いている間だけ判定する(他タブでは入力欄自体が無く、取得も不要)。
  const unofficialEventYmd = calendarDateToYmd(unofficialEventDate);
  const unofficialTitleOfficialKeyword = useOfficialEventGuide(
    unofficialEventTitle,
    unofficialEventYmd,
    selectedTab === "unofficial",
  );

  // レギュレーションの既定値を置き直す。利用者が自分で選んだあとは、その選択を尊重して触らない
  const applyDefaultRegulation = (value: number) => {
    if (isRegulationChangedByUser) return;

    setRegulationId(value);
  };

  /*
   * タブの切り替え。
   *
   * レギュレーションの既定値も切り替え先に合わせて置き直す。公式イベント以外のタブでは
   * 選んだイベントはその記録に紐づかないため、イベント由来の既定値(エクストラバトルの日
   * →エクストラ)を持ち越すと、自由形式・Tonamel の記録までエクストラで登録されてしまう。
   */
  const handleTabSelectionChange = (key: React.Key) => {
    const next = parseRecordCreateTab(String(key));
    if (!next) return;

    writeRecordCreateSelectedTab(next);
    setSelectedTab(next);
    applyDefaultRegulation(
      defaultRegulationIdForRecordForm(next === "official", selectedOfficialEventOption),
    );
  };

  /*
   * 公式イベントの選択。エクストラバトルの日はエクストラレギュレーションで行われるため、
   * 選んだ時点でレギュレーションの既定値も切り替える(選び直し・選択解除では戻す)。
   */
  const selectOfficialEventOption = (option: OfficialEventOption | null) => {
    setSelectedOfficialEventOption(option);
    applyDefaultRegulation(defaultRegulationIdForRecordForm(true, option));
  };

  /*
   * レギュレーションの選択(3タブ共通)。一度でも自分で選んだら、以降は公式イベントの
   * 既定値で上書きしない。
   *
   * 選択中のものを押し直しただけなら「自分で選んだ」とはみなさない。値が変わらないのに
   * 以後イベント由来の既定値が効かなくなるのは、操作と結果が結びつかない。
   */
  const changeRegulationByUser = (value: number) => {
    if (value === regulationId) return;

    setIsRegulationChangedByUser(true);
    setRegulationId(value);
  };

  // 誘導パネルから公式イベントタブへ切り替える。入力済みの開催日を公式タブへ
  // 引き継ぎ、その日の公式イベント候補をすぐ選べる状態にする
  const handleGuideToOfficialTab = () => {
    setSelectedDate(unofficialEventDate);
    // イベントの選択解除は最後に行う。タブ切替が読む selectedOfficialEventOption は
    // この描画時点の値(＝解除前)なので、先に解除しても既定値には反映されない
    handleTabSelectionChange("official");
    selectOfficialEventOption(null);
    sendGAEvent("event", "official_event_guide_click", { source: "record_create" });
  };

  // 自由形式はイベント名が入力されていれば作成可能（デッキは任意）
  const isDisabledCreateUnofficialRecord =
    !(unofficialEventTitle.trim() !== "" && !isUnofficialEventTitleTooLong) ||
    !isRecordableEventDate(unofficialEventDate) ||
    isSubmitting;

  // 開いているタブの必須項目がそろったか(上の3つから送信中を除いたもの)。
  // フォームのどこで止まったかの計測にだけ使う(hooks/useRecordFormSteps)
  const isRequiredFilled =
    selectedTab === "official"
      ? !!selectedOfficialEventOption
      : selectedTab === "tonamel"
        ? isValidTonamelEvent && isRecordableEventDate(tonamelEventDate)
        : unofficialEventTitle.trim() !== "" &&
          !isUnofficialEventTitleTooLong &&
          isRecordableEventDate(unofficialEventDate);
  useRecordFormSteps({ filled: isRequiredFilled, hasDeck: selectedDeckOption !== null });

  /*
   * デッキが変更されたとき、SWR でデッキコードが取得され次第
   * 最初のバージョンをデフォルトとして設定する。
   * effect で設定すると前の選択での描画が一度挟まるので、一覧と操作の有無を控えておき
   * 変わったときに描画中に設定する
   */
  useSyncOnChange({ deckcodeData, isDeckChangedByUser }, () => {
    // SWR がまだ取得中の場合は待つ（isDeckChangedByUser は true のまま）
    if (isDeckChangedByUser && deckcodeData !== undefined) {
      if (deckcodeData.length === 0) {
        setSelectedDeckCodeOption(null);
      } else {
        setSelectedDeckCodeOption(
          convertToDeckCodeOption(deckcodeData[0], deckcodeData.length),
        );
      }
      setImageLoadedForDeckCode(false);
      setIsDeckChangedByUser(false);
    }
  });

  /*
   * デッキ選択セレクターのメニューを開いたときに、キーボードの表示を待ってから
   * 固定ヘッダー分(80px)だけ下げた上部へスクロールし、メニューの場所を空ける。
   *
   * onFocus と onMenuOpen の両方から続けて呼ばれるので、前の分を取りやめて二重に走らせない
   */
  const handleDeckSelectOpen = () => {
    setIsDeckSelectOpened(true);
    cancelDeckSelectScrollRef.current?.();
    cancelDeckSelectScrollRef.current = scrollToPageTopAfterKeyboard(
      deckSelectRef.current,
      80,
    );
  };

  /*
   * 自由形式の記録を作るときに、先に作った自由形式イベント。
   *
   * 自由形式は イベント → 記録 の 2 回に分けて作る。記録の作成に失敗したあと押し直すたびに
   * イベントを作り直すと、どの記録からも参照されないイベントが増えていく(通信が切れた・
   * デプロイ中に当たった、などで起きる)。同じ内容(名前と開催日)でやり直すときは、
   * 前回作ったものを使い回す(クイック記録の savedPartsRef と同じ考え方)。
   * 内容を変えてからやり直したときは使い回さない(前のぶんは残るが、名前の違うイベントに
   * 記録を付けてしまうよりよい)。
   */
  const pendingUnofficialEventRef = useRef<{ key: string; id: string } | null>(null);

  /*
   * 記録を作り、記録の画面へ進む。3 種別(公式イベント・Tonamel・自由形式)で共通。
   *
   * prepare は送る記録の中身を組み立てる(自由形式はここでイベントを作る)。prepare と記録の作成で
   * 失敗したときは、失敗と示して押し直せるようにする。
   *
   * 記録ができたあとの処理(応答の読み取り・計測・通知の再取得など)で例外が出ても、失敗とはしない。
   * 失敗と出すと押し直され、同じ記録が二重にできる(クイック記録・対戦の追加と同じ方針)。
   */
  async function submitRecord(prepare: () => Promise<RecordCreateRequestType>) {
    setIsSubmitting(true);
    markRecordFormSubmitted();

    const toastId = addToast({
      title: "記録作成中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    let record: RecordCreateRequestType;
    let nextTries: ReturnType<typeof prefetchNextTries>;
    let res: Response;
    try {
      record = await prepare();
      nextTries = prefetchNextTries(record);

      res = await fetch("/api/records", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(record),
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }
    } catch (error) {
      console.error(error);

      const errorMessage =
        errorMessageOf(error);

      if (toastId) {
        closeToast(toastId);
      }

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

      setIsSubmitting(false);

      onClose();
      return;
    }

    // ここから先は記録ができている
    pendingUnofficialEventRef.current = null;
    forgetRecordLists();

    if (toastId) {
      closeToast(toastId);
    }

    addToast({
      title: "記録作成完了",
      description: "記録を作成しました",
      color: "success",
      timeout: 3000,
    });

    let createdId: string | null = null;
    try {
      const ret: RecordCreateResponseType = await res.json();
      createdId = ret.id;
      // 遷移先の骨格を、この記録の形に合わせる
      rememberRecordShape(ret);
      void nextTries.then((items) => {
        if (items) rememberRecordIfUnknown(ret.id, { nextTries: items });
      });

      // 記録作成のベースライン計測。導線(通常フォーム/クイック記録)を問わず
      // 「記録が作られた」ことを1つのイベントで追えるようにしておく。
      // 施策単位の quick_record_saved とは目的が違うので、両方送る。
      sendGAEvent("event", "record_created", {
        entry_point: "form",
        event_type:
          record.official_event_id !== 0
            ? "official"
            : record.tonamel_event_id !== ""
              ? "tonamel"
              : "unofficial",
        with_deck: record.deck_id !== "" || record.deck_code_id !== "",
      });

      triggerNotificationsRefresh();
      // 作ったばかりの記録が「記録中」になる。画面下のバーにすぐ出す
      refreshRecordingNow();
      // 使用デッキのきずなLv.が動く(記録の数・日数・舞台)
      refreshKizuna();
      // 価値を体験した直後に通知の許諾を求める(遷移先で PushPermissionPrompt が出す)
      markRecordCreatedForPushPrompt();
    } catch (error) {
      console.error(error);
    }

    // 応答が読めなかったときは、作った記録の ID が分からないので記録の一覧へ進む
    router.push(createdId ? "/records/" + createdId : "/records");
  }

  // 3 種別で共通の記録の中身。種別ごとのイベントの ID は、呼び出し側で上書きする
  function recordRequest(
    eventDateISO: string,
    deckId: string,
    deckCodeId: string,
  ): RecordCreateRequestType {
    return {
      official_event_id: 0,
      tonamel_event_id: "",
      friend_id: "",
      deck_id: deckId,
      deck_code_id: deckCodeId,
      private_flg: true,
      ignore_stats_flg: ignoreStatsFlg,
      regulation_id: regulationId,
      tcg_meister_url: "",
      memo: "",
      event_date: eventDateISO,
      unofficial_event_id: "",
      // タグは大会順位のように結果が出てから付けるものが多いため、
      // 作成時は空にして記録詳細から付けてもらう。
      tag_ids: [],
    };
  }

  /*
   *
   *
   * 公式イベント用の記録を作成する関数
   *
   *
   */
  async function createOfficialEventRecord(
    officialEventId: number,
    eventDate: Date,
    deckId: string,
    deckCodeId: string,
  ) {
    // eventDate は JST オフセット付き(例: 2026-06-29T00:00:00+09:00)で渡される。
    // toISOString() を使うと UTC に変換され日付が一日前へずれるため、JSTの暦日へ直して組み立てる
    // (端末のタイムゾーンで読むと、UTCより西の端末で同じように前日へずれる)。
    const eventDateISO = `${toJSTDateString(eventDate)}T00:00:00Z`;

    await submitRecord(async () => ({
      ...recordRequest(eventDateISO, deckId, deckCodeId),
      official_event_id: officialEventId,
    }));
  }

  /*
   *
   *
   * Tonamel用の記録を作成する関数
   *
   *
   */
  async function createTonamelEventRecord(
    tonamelEventId: string,
    eventDate: CalendarDate,
    deckId: string,
    deckCodeId: string,
  ) {
    const eventDateISO = `${calendarDateToYmd(eventDate)}T00:00:00Z`;

    await submitRecord(async () => ({
      ...recordRequest(eventDateISO, deckId, deckCodeId),
      tonamel_event_id: tonamelEventId,
    }));
  }

  /*
   *
   *
   * 自由形式イベント用の記録を作成する関数
   *
   * 非公式イベントやTonamel以外で運営される大会など、
   * ユーザが任意に開催日とイベント名を入力して記録を作成する
   *
   */
  async function createUnofficialRecord(
    eventDate: CalendarDate,
    eventTitle: string,
    deckId: string,
    deckCodeId: string,
  ) {
    const eventDateISO = `${calendarDateToYmd(eventDate)}T00:00:00Z`;

    await submitRecord(async () => {
      // 1. 先に自由形式イベント(unofficial_events)を作成し、そのIDを取得する。
      //    records とは疎結合とし、records は unofficial_event_id で参照する。
      //    前回の失敗で同じ内容のイベントを作ってあれば、作り直さずにそれを使う。
      const unofficialEventReq: UnofficialEventCreateRequestType = {
        title: eventTitle.trim(),
        date: eventDateISO,
      };
      const key = JSON.stringify(unofficialEventReq);
      const pending = pendingUnofficialEventRef.current;
      let unofficialEventId = pending?.key === key ? pending.id : "";

      if (!unofficialEventId) {
        const unofficialEventRes = await fetch("/api/unofficial_events", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(unofficialEventReq),
        });

        if (!unofficialEventRes.ok) {
          throw new Error(await httpErrorMessage(unofficialEventRes));
        }

        const unofficialEvent: UnofficialEventCreateResponseType =
          await unofficialEventRes.json();
        unofficialEventId = unofficialEvent.id;
        pendingUnofficialEventRef.current = { key, id: unofficialEventId };
      }

      // 2. 取得した unofficial_event_id を使って記録を作成する。
      return {
        ...recordRequest(eventDateISO, deckId, deckCodeId),
        unofficial_event_id: unofficialEventId,
      };
    });
  }

  return (
    <>
      <Modal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        size="md"
        placement="center"
        hideCloseButton
        isDismissable={false}
        classNames={{
          base: "bg-transparent shadow-none sm:max-w-full",
        }}
      >
        <ModalContent>
          {() => (
            <>
              <ModalHeader className=""></ModalHeader>
              <ModalBody className="">
                <div className="flex items-center justify-center">
                  <Spinner size="lg" />
                </div>
              </ModalBody>
              <ModalFooter className=""></ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      <div className="flex flex-col pt-1 w-full">
        <Tabs
          fullWidth
          size="md"
          selectedKey={selectedTab}
          onSelectionChange={handleTabSelectionChange}
          className={`${HEADER_BAR} pl-1 pr-1 font-bold`}
        >
          {/*
           *
           *
           * 公式イベント
           *
           *
           */}
          <Tab key="official" title="公式イベント" isDisabled={false}>
            <div className="pt-9 pb-1.5 flex flex-col gap-2">
              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={1} required>
                  開催日
                </StepLabel>

                <HydratedDatePicker
                  name="record-create-official-event-date"
                  aria-label="開催日"
                  radius="none"
                  size="sm"
                  firstDayOfWeek="sun"
                  defaultValue={selectedDate}
                  value={selectedDate}
                  onChange={(value) => {
                    setSelectedDate(value == null ? today(JST_TIME_ZONE) : value);
                    selectOfficialEventOption(null);
                    // 別の日を選んだ時点で、URL 指定のイベントは選び直しになる
                    setPresetOfficialEventId(0);
                  }}
                />
              </div>

              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={2} required>
                  イベント
                </StepLabel>

                <OfficialEventSelect
                  instanceId="record-create-official-event"
                  date={officialEventDateKey}
                  selectedId={selectedOfficialEventOption?.id ?? null}
                  onChange={(option) => {
                    selectOfficialEventOption(option);
                    setPresetOfficialEventId(0);
                  }}
                  // 公式イベントのタブを見ている間だけ取りに行く
                  enabled={selectedTab === "official"}
                  initialEvents={initial_official_events}
                  initialEventsDate={initial_official_event_date}
                  presetId={presetOfficialEventId}
                />
              </div>

              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={3}>デッキ</StepLabel>

                <div ref={deckSelectRef}>
                  <Select
                    instanceId="record-create-official-deck"
                    // 案内文(placeholder)は読み上げの名前にならないので、名前を別に付ける
                    aria-label="デッキを検索"
                    theme={reactSelectTheme}
                    placeholder={
                      <div className="flex items-center gap-2">
                        <div className="text-xl">
                          <CgSearch />
                        </div>
                        <span className="text-sm">デッキ名・ポケモン名で検索</span>
                      </div>
                    }
                    //isLoading={}
                    // menuPosition="fixed" 時、react-selectは menuPlacement="bottom" を
                    // 指定していても下方向のスペースが minMenuHeight 未満だと上に反転してしまう。
                    // 選択バーの下に必ず表示させるため、既定値(140px)ではなく0にして反転を防ぐ。
                    minMenuHeight={0}
                    isClearable={true}
                    isSearchable={true}
                    noOptionsMessage={() => deckOptionsMessage}
                    options={deckOptions}
                    filterOption={filterDeckOption}
                    value={selectedDeckOption}
                    onChange={(option) => {
                      setSelectedDeckOption(option);
                      setImageLoaded(false);
                      setSelectedDeckCodeOption(null);
                      setIsDeckChangedByUser(true);
                      setImageLoadedForDeckCode(false);
                    }}
                    onFocus={handleDeckSelectOpen}
                    onMenuOpen={handleDeckSelectOpen}
                    // menuPosition="fixed" は開いた瞬間のビューポート座標でメニュー位置を
                    // 固定してしまう。handleDeckSelectOpen によるスクロール(iOSキーボード
                    // 表示時のスクロールを含む)がメニュー表示後に発生すると、fixedな座標は
                    // それに追従できずズレて表示されてしまう(iOS PWAで顕著)。ページのスクロール
                    // に追従する既定の位置指定(absolute)にすることでズレを防ぐ。
                    menuPortalTarget={
                      typeof document !== "undefined" ? document.body : null
                    }
                    styles={{
                      control: reactSelectControlStyle,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      // メニューがコントロール幅を超えて横に広がりページ全体のレイアウトを
                      // 崩さないよう、明示的に横方向のはみ出しをクリップする
                      menu: (base) => ({
                        ...base,
                        maxWidth: "100%",
                        overflow: "hidden",
                      }),
                    }}
                    menuPlacement="bottom"
                    //menuShouldBlockScroll={true}
                    // スクロールへの追従は handleDeckSelectOpen 側で行うため、
                    // react-select 側の自動スクロールとの競合を避けるため無効化する
                    menuShouldScrollIntoView={false}
                    onMenuClose={() => {
                      (document.activeElement as HTMLElement)?.blur();
                    }}
                    components={{ MenuList: MenuListScrollToSelected }}
                    formatOptionLabel={(option, { context }) => {
                      if (context === "menu") {
                        return (
                          <div className="text-sm truncate border-1 p-2">
                            <div className="grid min-w-0">
                              <span className="truncate">
                                {option.date_label}
                              </span>

                              <div className="pl-0.5 flex items-center gap-2 min-w-0">
                                <DeckSprites sprites={option.pokemon_sprites} size={28} />
                                <span className="truncate">{option.name}</span>
                                {option.is_favorited && <FavoriteStar />}
                              </div>

                              <span className="pt-1">
                                <div className="relative w-full aspect-2/1 overflow-hidden">
                                  {!imageLoaded && (
                                    <Skeleton className="absolute inset-0 rounded-lg" />
                                  )}
                                  <Image
                                    radius="none"
                                    shadow="none"
                                    alt={
                                      option.latest_deck_code?.code || "デッキコードなし"
                                    }
                                    src={
                                      option.latest_deck_code?.code
                                        ? deckImageUrl(option.latest_deck_code.code)
                                        : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                                    }
                                    className="w-full h-full object-cover"
                                    onLoad={() => setImageLoaded(true)}
                                  />
                                </div>
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="pl-1 flex items-center gap-2 text-sm min-w-0">
                          <DeckSprites sprites={selectedDeckSprites} size={28} />
                          <span className="truncate">{option.name}</span>
                          {option.is_favorited && <FavoriteStar />}
                        </div>
                      );
                    }}
                  />
                </div>
              </div>

              <div className="pb-1.5 flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <label
                    className="text-sm font-medium"
                    htmlFor="record-create-official-deck-version"
                  >
                    バージョン
                  </label>
                  {isDeckVersionRequired && <RequiredBadge />}
                </div>
                <div>
                  <Select
                    instanceId="record-create-official-deck-version"
                    inputId="record-create-official-deck-version"
                    theme={reactSelectTheme}
                    // menuPosition="fixed" 時、react-selectは menuPlacement="bottom" を
                    // 指定していても下方向のスペースが minMenuHeight 未満だと上に反転してしまう。
                    // 選択バーの下に必ず表示させるため、大きな値ではなく0にして反転を防ぐ。
                    minMenuHeight={0}
                    maxMenuHeight={270}
                    placeholder={
                      <div className="flex items-center gap-2">
                        <span className="text-sm">バージョン</span>
                      </div>
                    }
                    isLoading={deckcodeLoading}
                    isDisabled={!selectedDeckOption || deckcodeLoading}
                    isClearable={true}
                    isSearchable={false}
                    noOptionsMessage={() => deckcodeOptionsMessage}
                    options={deckcodeOptions}
                    value={selectedDeckCodeOptionLabeled}
                    onChange={(option) => {
                      setSelectedDeckCodeOption(option);
                      setImageLoadedForDeckCode(false);
                    }}
                    menuPosition="fixed"
                    menuPortalTarget={
                      typeof document !== "undefined" ? document.body : null
                    }
                    styles={{
                      control: reactSelectControlStyle,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      // メニューがコントロール幅を超えて横に広がりページ全体のレイアウトを
                      // 崩さないよう、明示的に横方向のはみ出しをクリップする
                      menu: (base) => ({
                        ...base,
                        maxWidth: "100%",
                        overflow: "hidden",
                      }),
                    }}
                    menuPlacement="bottom"
                    menuShouldScrollIntoView={true}
                    components={{ MenuList: MenuListScrollToSelected }}
                    formatOptionLabel={(option, { context }) => {
                      if (context === "menu") {
                        return (
                          <div className="text-sm truncate border-1 p-2">
                            <div className="grid min-w-0">
                              <span className="truncate">
                                作成日：{option.created_at}
                              </span>
                              <span className="flex items-center gap-2 min-w-0">
                                <DeckSprites sprites={versionSpritesOf(option)} size={28} />
                                <span className="truncate">Ver.{option.label}</span>
                              </span>
                              <span className="truncate">
                                デッキコード：{option.code}
                              </span>
                              <span className="pt-1">
                                <div className="relative w-full aspect-2/1 overflow-hidden">
                                  {!imageLoadedForDeckCode && (
                                    <Skeleton className="absolute inset-0 rounded-lg" />
                                  )}
                                  <Image
                                    radius="none"
                                    shadow="none"
                                    alt={option.code}
                                    src={deckImageUrl(option.code)}
                                    className="w-full h-full object-cover"
                                    onLoad={() => setImageLoadedForDeckCode(true)}
                                  />
                                </div>
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          <DeckSprites sprites={versionSpritesOf(option)} size={28} />
                          <span className="truncate">Ver.{option.label}</span>
                        </div>
                      );
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 pb-1.5">
                <div className="relative w-full aspect-2/1 overflow-hidden">
                  {!imageLoadedForDeckCode && (
                    <Skeleton className="absolute inset-0 rounded-lg" />
                  )}
                  <Image
                    radius="sm"
                    shadow="none"
                    alt={selectedDeckCodeOption?.code || "デッキコードなし"}
                    src={
                      selectedDeckCodeOption?.code
                        ? deckImageUrl(selectedDeckCodeOption.code)
                        : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                    }
                    className="z-0 w-full h-full object-cover"
                    onLoad={() => setImageLoadedForDeckCode(true)}
                    onError={() => {}}
                  />
                </div>
              </div>

              <RegulationOption
                regulationId={regulationId}
                setRegulationId={changeRegulationByUser}
              />

              <IgnoreStatsOption
                ignoreStatsFlg={ignoreStatsFlg}
                setIgnoreStatsFlg={setIgnoreStatsFlg}
              />

              <Button
                color="primary"
                isDisabled={isDisabledCreateOfficialEventRecord || isDeckVersionInvalid}
                onPress={async () => {
                  onOpen();
                  await createOfficialEventRecord(
                    selectedOfficialEventOption ? selectedOfficialEventOption.id : 0,
                    selectedOfficialEventOption
                      ? selectedOfficialEventOption.date
                      : new Date(),
                    selectedDeckOption ? selectedDeckOption.id : "",
                    selectedDeckCodeOption ? selectedDeckCodeOption.id : "",
                  );
                }}
                className="font-bold"
              >
                記録を作成
              </Button>
            </div>
          </Tab>

          {/*
           *
           *
           * Tonamel
           *
           *
           */}

          <Tab key="tonamel" title="Tonamel" isDisabled={false}>
            <div className="pt-9 pb-1.5 flex flex-col gap-2">
              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={1} required>
                  開催日
                </StepLabel>

                <HydratedDatePicker
                  name="record-create-tonamel-event-date"
                  aria-label="開催日"
                  radius="none"
                  size="sm"
                  firstDayOfWeek="sun"
                  defaultValue={tonamelEventDate}
                  value={tonamelEventDate}
                  onChange={(value) => {
                    setTonamelEventDate(
                      value == null ? today(JST_TIME_ZONE) : value,
                    );
                  }}
                />
              </div>

              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={2} required>
                  イベントID
                </StepLabel>

                <Input
                  isRequired
                  type="text"
                  radius="none"
                  // 英数字のID。先頭の大文字化・自動修正を止める(iOS は勝手に書き換える)
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  autoComplete="off"
                  placeholder="例）YFUVY"
                  isInvalid={showsTonamelEventError}
                  errorMessage={
                    isTonamelEventUnavailable
                      ? TONAMEL_EVENT_UNAVAILABLE_MESSAGE
                      : TONAMEL_EVENT_INVALID_MESSAGE
                  }
                  value={tonamelEventId}
                  onChange={(e) => setTonamelEventId(e.target.value)}
                  onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
                />
              </div>
              {/*
               * イベントのプレビュー。
               *
               * 「3 デッキ」以降がタブを切り替えても動かないよう、公式イベントの
               * 「2 の入力欄＋プレビュー」と高さの合計を揃えている。
               *
               *   公式イベント : 検索セレクト 38px ＋ プレビューカード 116px = 154px
               *   Tonamel     : イベントID欄 40px ＋ ここ           114px = 154px
               *                 (イベント名 24px + gap 6px + 画像 72px + pb-3 12px)
               *
               * 画像の枠を w-2/5 のような「画面幅に対する比」にすると高さが端末幅で変わり、
               * 揃うのが特定の幅のときだけになる。w-36(9rem = 144px)× aspect-video で
               * 81px に確定させ、余りの 3px を下余白(pb-0.75)で埋める。
               * どれも rem なので、ルートの文字サイズを上げる帯でも比率のまま拡大される。
               */}
              <div className="flex flex-col items-center gap-1.5">
                <div className="flex justify-center w-4/5">
                  <span>『</span>
                  <span className="truncate">
                    {tonamelEventTitle ? tonamelEventTitle : "イベント名"}
                  </span>
                  <span>』</span>
                </div>
                <div className="w-36 pb-0.75">
                  <div className="relative w-full aspect-video overflow-hidden rounded-lg">
                    {showsTonamelEventError && <Skeleton className="absolute inset-0" />}
                    <Image
                      removeWrapper
                      className="absolute inset-0 z-0 w-full h-full object-contain"
                      radius="none"
                      shadow="none"
                      alt={tonamelEventTitle ? tonamelEventTitle : "Tonamelイベント画像"}
                      src={
                        tonamelEventImage
                          ? tonamelEventImage
                          : "https://tonamel.com/nuxt/6421c0babd-048e71d12e-3c73406b87-f5f712130f/_nuxt/assets/images/figures/logo/cover.3df31ff29b40f8d4032c417f126b9713.jpg"
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={3}>デッキ</StepLabel>

                <div ref={deckSelectRef}>
                  <Select
                    instanceId="record-create-tonamel-deck"
                    // 案内文(placeholder)は読み上げの名前にならないので、名前を別に付ける
                    aria-label="デッキを検索"
                    theme={reactSelectTheme}
                    placeholder={
                      <div className="flex items-center gap-2">
                        <div className="text-xl">
                          <CgSearch />
                        </div>
                        <span className="text-sm">デッキ名・ポケモン名で検索</span>
                      </div>
                    }
                    //isLoading={}
                    // menuPosition="fixed" 時、react-selectは menuPlacement="bottom" を
                    // 指定していても下方向のスペースが minMenuHeight 未満だと上に反転してしまう。
                    // 選択バーの下に必ず表示させるため、既定値(140px)ではなく0にして反転を防ぐ。
                    minMenuHeight={0}
                    isClearable={true}
                    isSearchable={true}
                    noOptionsMessage={() => deckOptionsMessage}
                    options={deckOptions}
                    filterOption={filterDeckOption}
                    value={selectedDeckOption}
                    onChange={(option) => {
                      setSelectedDeckOption(option);
                      setImageLoaded(false);
                      setSelectedDeckCodeOption(null);
                      setIsDeckChangedByUser(true);
                      setImageLoadedForDeckCode(false);
                    }}
                    onFocus={handleDeckSelectOpen}
                    onMenuOpen={handleDeckSelectOpen}
                    // menuPosition="fixed" は開いた瞬間のビューポート座標でメニュー位置を
                    // 固定してしまう。handleDeckSelectOpen によるスクロール(iOSキーボード
                    // 表示時のスクロールを含む)がメニュー表示後に発生すると、fixedな座標は
                    // それに追従できずズレて表示されてしまう(iOS PWAで顕著)。ページのスクロール
                    // に追従する既定の位置指定(absolute)にすることでズレを防ぐ。
                    menuPortalTarget={
                      typeof document !== "undefined" ? document.body : null
                    }
                    styles={{
                      control: reactSelectControlStyle,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      // メニューがコントロール幅を超えて横に広がりページ全体のレイアウトを
                      // 崩さないよう、明示的に横方向のはみ出しをクリップする
                      menu: (base) => ({
                        ...base,
                        maxWidth: "100%",
                        overflow: "hidden",
                      }),
                    }}
                    menuPlacement="bottom"
                    //menuShouldBlockScroll={true}
                    // スクロールへの追従は handleDeckSelectOpen 側で行うため、
                    // react-select 側の自動スクロールとの競合を避けるため無効化する
                    menuShouldScrollIntoView={false}
                    onMenuClose={() => {
                      (document.activeElement as HTMLElement)?.blur();
                    }}
                    components={{ MenuList: MenuListScrollToSelected }}
                    formatOptionLabel={(option, { context }) => {
                      if (context === "menu") {
                        return (
                          <div className="text-sm truncate border-1 p-2">
                            <div className="grid min-w-0">
                              <span className="truncate">
                                {option.date_label}
                              </span>

                              <div className="flex items-center gap-2 min-w-0">
                                <DeckSprites sprites={option.pokemon_sprites} size={28} />
                                <span className="truncate">{option.name}</span>
                                {option.is_favorited && <FavoriteStar />}
                              </div>

                              <span className="pt-1">
                                <div className="relative w-full aspect-2/1 overflow-hidden">
                                  {!imageLoaded && (
                                    <Skeleton className="absolute inset-0 rounded-lg" />
                                  )}
                                  <Image
                                    radius="none"
                                    shadow="none"
                                    alt={
                                      option.latest_deck_code?.code || "デッキコードなし"
                                    }
                                    src={
                                      option.latest_deck_code?.code
                                        ? deckImageUrl(option.latest_deck_code.code)
                                        : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                                    }
                                    className="w-full h-full object-cover"
                                    onLoad={() => setImageLoaded(true)}
                                  />
                                </div>
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          <DeckSprites sprites={selectedDeckSprites} size={28} />
                          <span className="truncate">{option.name}</span>
                          {option.is_favorited && <FavoriteStar />}
                        </div>
                      );
                    }}
                  />
                </div>
              </div>

              <div className="pb-1.5 flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <label
                    className="text-sm font-medium"
                    htmlFor="record-create-tonamel-deck-version"
                  >
                    バージョン
                  </label>
                  {isDeckVersionRequired && <RequiredBadge />}
                </div>
                <div>
                  <Select
                    instanceId="record-create-tonamel-deck-version"
                    inputId="record-create-tonamel-deck-version"
                    theme={reactSelectTheme}
                    // menuPosition="fixed" 時、react-selectは menuPlacement="bottom" を
                    // 指定していても下方向のスペースが minMenuHeight 未満だと上に反転してしまう。
                    // 選択バーの下に必ず表示させるため、大きな値ではなく0にして反転を防ぐ。
                    minMenuHeight={0}
                    maxMenuHeight={270}
                    placeholder={
                      <div className="flex items-center gap-2">
                        <span className="text-sm">バージョン</span>
                      </div>
                    }
                    isLoading={deckcodeLoading}
                    isDisabled={!selectedDeckOption || deckcodeLoading}
                    isClearable={true}
                    isSearchable={false}
                    noOptionsMessage={() => deckcodeOptionsMessage}
                    options={deckcodeOptions}
                    value={selectedDeckCodeOptionLabeled}
                    onChange={(option) => {
                      setSelectedDeckCodeOption(option);
                      setImageLoadedForDeckCode(false);
                    }}
                    menuPosition="fixed"
                    menuPortalTarget={
                      typeof document !== "undefined" ? document.body : null
                    }
                    styles={{
                      control: reactSelectControlStyle,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      // メニューがコントロール幅を超えて横に広がりページ全体のレイアウトを
                      // 崩さないよう、明示的に横方向のはみ出しをクリップする
                      menu: (base) => ({
                        ...base,
                        maxWidth: "100%",
                        overflow: "hidden",
                      }),
                    }}
                    menuPlacement="bottom"
                    menuShouldScrollIntoView={true}
                    components={{ MenuList: MenuListScrollToSelected }}
                    formatOptionLabel={(option, { context }) => {
                      if (context === "menu") {
                        return (
                          <div className="text-sm truncate border-1 p-2">
                            <div className="grid min-w-0">
                              <span className="truncate">
                                作成日：{option.created_at}
                              </span>
                              <span className="flex items-center gap-2 min-w-0">
                                <DeckSprites sprites={versionSpritesOf(option)} size={28} />
                                <span className="truncate">Ver.{option.label}</span>
                              </span>
                              <span className="truncate">
                                デッキコード：{option.code}
                              </span>
                              <span className="pt-1">
                                <div className="relative w-full aspect-2/1 overflow-hidden">
                                  {!imageLoadedForDeckCode && (
                                    <Skeleton className="absolute inset-0 rounded-lg" />
                                  )}
                                  <Image
                                    radius="none"
                                    shadow="none"
                                    alt={option.code}
                                    src={deckImageUrl(option.code)}
                                    className="w-full h-full object-cover"
                                    onLoad={() => setImageLoadedForDeckCode(true)}
                                  />
                                </div>
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          <DeckSprites sprites={versionSpritesOf(option)} size={28} />
                          <span className="truncate">Ver.{option.label}</span>
                        </div>
                      );
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 pb-1.5">
                <div className="relative w-full aspect-2/1 overflow-hidden">
                  {!imageLoadedForDeckCode && (
                    <Skeleton className="absolute inset-0 rounded-lg" />
                  )}
                  <Image
                    radius="sm"
                    shadow="none"
                    alt={selectedDeckCodeOption?.code || "デッキコードなし"}
                    src={
                      selectedDeckCodeOption?.code
                        ? deckImageUrl(selectedDeckCodeOption.code)
                        : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                    }
                    className="z-0 w-full h-full object-cover"
                    onLoad={() => setImageLoadedForDeckCode(true)}
                    onError={() => {}}
                  />
                </div>
              </div>

              <RegulationOption
                regulationId={regulationId}
                setRegulationId={changeRegulationByUser}
              />

              <IgnoreStatsOption
                ignoreStatsFlg={ignoreStatsFlg}
                setIgnoreStatsFlg={setIgnoreStatsFlg}
              />

              <Button
                color="primary"
                isDisabled={isDisabledCreateTonamelEventRecord || isDeckVersionInvalid}
                onPress={async () => {
                  onOpen();
                  await createTonamelEventRecord(
                    tonamelEventId ? tonamelEventId : "",
                    tonamelEventDate,
                    selectedDeckOption ? selectedDeckOption.id : "",
                    selectedDeckCodeOption ? selectedDeckCodeOption.id : "",
                  );
                }}
                className="font-bold"
              >
                記録を作成
              </Button>
            </div>
          </Tab>

          {/*
           *
           *
           * 自由形式
           *
           *
           */}

          <Tab key="unofficial" title="自由形式" isDisabled={false}>
            <div className="pt-9 pb-1.5 flex flex-col gap-2">
              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={1} required>
                  開催日
                </StepLabel>

                <HydratedDatePicker
                  name="record-create-unofficial-event-date"
                  aria-label="開催日"
                  radius="none"
                  size="sm"
                  firstDayOfWeek="sun"
                  defaultValue={unofficialEventDate}
                  value={unofficialEventDate}
                  onChange={(value) => {
                    setUnofficialEventDate(
                      value == null ? today(JST_TIME_ZONE) : value,
                    );
                  }}
                />
              </div>

              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={2} required>
                  イベント名など
                </StepLabel>

                <Input
                  isRequired
                  type="text"
                  radius="none"
                  placeholder="例）〇〇自主大会"
                  value={unofficialEventTitle}
                  onChange={(e) => setUnofficialEventTitle(e.target.value)}
                  onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
                  isInvalid={isUnofficialEventTitleTooLong}
                  errorMessage={`イベント名は${MAX_EVENT_TITLE_LENGTH}文字以内で入力してください`}
                />

                {/* 親が gap-1 のため、通知だけは入力欄との間隔を明示的に空ける */}
                {unofficialTitleOfficialKeyword && (
                  <div className="pt-1">
                    <OfficialEventGuideNote
                      keyword={unofficialTitleOfficialKeyword}
                      onSelectOfficial={handleGuideToOfficialTab}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1 pt-1">
                <StepLabel num={3}>デッキ</StepLabel>

                <div ref={deckSelectRef}>
                  <Select
                    instanceId="record-create-unofficial-deck"
                    // 案内文(placeholder)は読み上げの名前にならないので、名前を別に付ける
                    aria-label="デッキを検索"
                    theme={reactSelectTheme}
                    placeholder={
                      <div className="flex items-center gap-2">
                        <div className="text-xl">
                          <CgSearch />
                        </div>
                        <span className="text-sm">デッキ名・ポケモン名で検索</span>
                      </div>
                    }
                    // menuPosition="fixed" 時、react-selectは menuPlacement="bottom" を
                    // 指定していても下方向のスペースが minMenuHeight 未満だと上に反転してしまう。
                    // 選択バーの下に必ず表示させるため、既定値(140px)ではなく0にして反転を防ぐ。
                    minMenuHeight={0}
                    isClearable={true}
                    isSearchable={true}
                    noOptionsMessage={() => deckOptionsMessage}
                    options={deckOptions}
                    filterOption={filterDeckOption}
                    value={selectedDeckOption}
                    onChange={(option) => {
                      setSelectedDeckOption(option);
                      setImageLoaded(false);
                      setSelectedDeckCodeOption(null);
                      setIsDeckChangedByUser(true);
                      setImageLoadedForDeckCode(false);
                    }}
                    onFocus={handleDeckSelectOpen}
                    onMenuOpen={handleDeckSelectOpen}
                    // menuPosition="fixed" は開いた瞬間のビューポート座標でメニュー位置を
                    // 固定してしまう。handleDeckSelectOpen によるスクロール(iOSキーボード
                    // 表示時のスクロールを含む)がメニュー表示後に発生すると、fixedな座標は
                    // それに追従できずズレて表示されてしまう(iOS PWAで顕著)。ページのスクロール
                    // に追従する既定の位置指定(absolute)にすることでズレを防ぐ。
                    menuPortalTarget={
                      typeof document !== "undefined" ? document.body : null
                    }
                    styles={{
                      control: reactSelectControlStyle,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      // メニューがコントロール幅を超えて横に広がりページ全体のレイアウトを
                      // 崩さないよう、明示的に横方向のはみ出しをクリップする
                      menu: (base) => ({
                        ...base,
                        maxWidth: "100%",
                        overflow: "hidden",
                      }),
                    }}
                    menuPlacement="bottom"
                    // スクロールへの追従は handleDeckSelectOpen 側で行うため、
                    // react-select 側の自動スクロールとの競合を避けるため無効化する
                    menuShouldScrollIntoView={false}
                    onMenuClose={() => {
                      (document.activeElement as HTMLElement)?.blur();
                    }}
                    components={{ MenuList: MenuListScrollToSelected }}
                    formatOptionLabel={(option, { context }) => {
                      if (context === "menu") {
                        return (
                          <div className="text-sm truncate border-1 p-2">
                            <div className="grid min-w-0">
                              <span className="truncate">
                                {option.date_label}
                              </span>

                              <div className="flex items-center gap-2 min-w-0">
                                <DeckSprites sprites={option.pokemon_sprites} size={28} />
                                <span className="truncate">{option.name}</span>
                                {option.is_favorited && <FavoriteStar />}
                              </div>

                              <span className="pt-1">
                                <div className="relative w-full aspect-2/1 overflow-hidden">
                                  {!imageLoaded && (
                                    <Skeleton className="absolute inset-0 rounded-lg" />
                                  )}
                                  <Image
                                    radius="none"
                                    shadow="none"
                                    alt={
                                      option.latest_deck_code?.code || "デッキコードなし"
                                    }
                                    src={
                                      option.latest_deck_code?.code
                                        ? deckImageUrl(option.latest_deck_code.code)
                                        : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                                    }
                                    className="w-full h-full object-cover"
                                    onLoad={() => setImageLoaded(true)}
                                  />
                                </div>
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          <DeckSprites sprites={selectedDeckSprites} size={28} />
                          <span className="truncate">{option.name}</span>
                          {option.is_favorited && <FavoriteStar />}
                        </div>
                      );
                    }}
                  />
                </div>
              </div>

              <div className="pb-1.5 flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <label
                    className="text-sm font-medium"
                    htmlFor="record-create-unofficial-deck-version"
                  >
                    バージョン
                  </label>
                  {isDeckVersionRequired && <RequiredBadge />}
                </div>
                <div>
                  <Select
                    instanceId="record-create-unofficial-deck-version"
                    inputId="record-create-unofficial-deck-version"
                    theme={reactSelectTheme}
                    // menuPosition="fixed" 時、react-selectは menuPlacement="bottom" を
                    // 指定していても下方向のスペースが minMenuHeight 未満だと上に反転してしまう。
                    // 選択バーの下に必ず表示させるため、大きな値ではなく0にして反転を防ぐ。
                    minMenuHeight={0}
                    maxMenuHeight={270}
                    placeholder={
                      <div className="flex items-center gap-2">
                        <span className="text-sm">バージョン</span>
                      </div>
                    }
                    isLoading={deckcodeLoading}
                    isDisabled={!selectedDeckOption || deckcodeLoading}
                    isClearable={true}
                    isSearchable={false}
                    noOptionsMessage={() => deckcodeOptionsMessage}
                    options={deckcodeOptions}
                    value={selectedDeckCodeOptionLabeled}
                    onChange={(option) => {
                      setSelectedDeckCodeOption(option);
                      setImageLoadedForDeckCode(false);
                    }}
                    menuPosition="fixed"
                    menuPortalTarget={
                      typeof document !== "undefined" ? document.body : null
                    }
                    styles={{
                      control: reactSelectControlStyle,
                      menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                      // メニューがコントロール幅を超えて横に広がりページ全体のレイアウトを
                      // 崩さないよう、明示的に横方向のはみ出しをクリップする
                      menu: (base) => ({
                        ...base,
                        maxWidth: "100%",
                        overflow: "hidden",
                      }),
                    }}
                    menuPlacement="bottom"
                    menuShouldScrollIntoView={true}
                    components={{ MenuList: MenuListScrollToSelected }}
                    formatOptionLabel={(option, { context }) => {
                      if (context === "menu") {
                        return (
                          <div className="text-sm truncate border-1 p-2">
                            <div className="grid min-w-0">
                              <span className="truncate">
                                作成日：{option.created_at}
                              </span>
                              <span className="flex items-center gap-2 min-w-0">
                                <DeckSprites sprites={versionSpritesOf(option)} size={28} />
                                <span className="truncate">Ver.{option.label}</span>
                              </span>
                              <span className="truncate">
                                デッキコード：{option.code}
                              </span>
                              <span className="pt-1">
                                <div className="relative w-full aspect-2/1 overflow-hidden">
                                  {!imageLoadedForDeckCode && (
                                    <Skeleton className="absolute inset-0 rounded-lg" />
                                  )}
                                  <Image
                                    radius="none"
                                    shadow="none"
                                    alt={option.code}
                                    src={deckImageUrl(option.code)}
                                    className="w-full h-full object-cover"
                                    onLoad={() => setImageLoadedForDeckCode(true)}
                                  />
                                </div>
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          <DeckSprites sprites={versionSpritesOf(option)} size={28} />
                          <span className="truncate">Ver.{option.label}</span>
                        </div>
                      );
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 pb-1.5">
                <div className="relative w-full aspect-2/1 overflow-hidden">
                  {!imageLoadedForDeckCode && (
                    <Skeleton className="absolute inset-0 rounded-lg" />
                  )}
                  <Image
                    radius="sm"
                    shadow="none"
                    alt={selectedDeckCodeOption?.code || "デッキコードなし"}
                    src={
                      selectedDeckCodeOption?.code
                        ? deckImageUrl(selectedDeckCodeOption.code)
                        : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                    }
                    className="z-0 w-full h-full object-cover"
                    onLoad={() => setImageLoadedForDeckCode(true)}
                    onError={() => {}}
                  />
                </div>
              </div>

              <RegulationOption
                regulationId={regulationId}
                setRegulationId={changeRegulationByUser}
              />

              <IgnoreStatsOption
                ignoreStatsFlg={ignoreStatsFlg}
                setIgnoreStatsFlg={setIgnoreStatsFlg}
              />

              <Button
                color="primary"
                isDisabled={isDisabledCreateUnofficialRecord || isDeckVersionInvalid}
                onPress={async () => {
                  onOpen();
                  await createUnofficialRecord(
                    unofficialEventDate,
                    unofficialEventTitle,
                    selectedDeckOption ? selectedDeckOption.id : "",
                    selectedDeckCodeOption ? selectedDeckCodeOption.id : "",
                  );
                }}
                className="font-bold"
              >
                記録を作成
              </Button>
            </div>
          </Tab>
        </Tabs>
      </div>
    </>
  );
}

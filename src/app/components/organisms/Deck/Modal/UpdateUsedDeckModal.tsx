import useSWR, { mutate } from "swr";

import WindowedSelect from "@app/components/molecules/Select/WindowedSelect";
import Select from "react-select";
import PulseSkeleton from "@app/components/molecules/Skeleton/PulseSkeleton";
import { Modal } from "@app/components/atoms/AppModal";
import DeckSprites from "@app/components/molecules/DeckSprites";
import { reactSelectTheme } from "@app/components/molecules/Select/reactSelectStyles";

import { SetStateAction, Dispatch } from "react";
import { useEffect, useRef, useState } from "react";

import { addToast, closeToast } from "@heroui/react";
import { Image } from "@heroui/react";
import { Button } from "@heroui/react";

import { CgSearch } from "react-icons/cg";
import { LuStar } from "react-icons/lu";

import { ModalContent, ModalHeader, ModalBody, ModalFooter } from "@heroui/react";

import { RecordGetByIdResponseType } from "@app/types/record";
import { DEFAULT_REGULATION_ID } from "@app/types/regulation";
import { RecordUpdateRequestType, RecordUpdateResponseType } from "@app/types/record";

import { DeckGetAllType, DeckData, isFavoritedDeck } from "@app/types/deck";
import { DeckCodeType } from "@app/types/deck_code";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { DECK_OPTIONS_SWR_KEY } from "@app/utils/deckOptionsClient";
import { deckOptionDateLabel } from "@app/utils/deckOptions";
import { matchesNameOrSprites } from "@app/utils/searchText";
import { usePokemonSpriteNames } from "@app/hooks/usePokemonSpriteNames";
import { deckSelectionSprites } from "@app/utils/deckSprite";

import { triggerNotificationsRefresh } from "@app/utils/notificationEvents";
import { formatJSTDateWithWeekday } from "@app/utils/date";
import { deckImageUrl } from "@app/utils/deckImage";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import { refreshKizuna } from "@app/utils/kizunaClient";
import { refreshRecordingNow } from "@app/utils/recordingNowClient";
import { recordNextStepKey } from "@app/hooks/useRecordNextStep";
import { katakanaToHiragana } from "@app/utils/kana";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";

// 失敗レスポンスのボディをそのまま返すと、選択肢を組み立てるmap/forEachがレンダー中に
// 例外になりページ全体が落ちる。取得できなかったことはSWRのerrorとして扱う。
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

type Props = {
  record: RecordGetByIdResponseType | null;
  setRecord: Dispatch<SetStateAction<RecordGetByIdResponseType | null>>;
  isOpen: boolean;
  onOpenChange: () => void;
};

export default function UpdateUsedDeckModal({
  record,
  setRecord,
  isOpen,
  onOpenChange,
}: Props) {
  // react-select をダークモードに追従させるテーマ
  // セレクターを閉じたときにフォーカスを引き受けるための要素
  // フォーカストラップを満たしつつキーボードを閉じるために使用
  const focusSinkRef = useRef<HTMLDivElement>(null);

  const [selectedDeckOption, setSelectedDeckOption] = useState<DeckOption | null>(null);
  const [selectedDeckCodeOption, setSelectedDeckCodeOption] =
    useState<DeckCodeOption | null>(null);

  const [imageLoadedForDeck, setImageLoadedForDeck] = useState(false);
  const [imageLoadedForDeckCode, setImageLoadedForDeckCode] = useState(false);

  const [isLoadingDeckOptions, setIsLoadingDeckOptions] = useState<boolean>(true);
  const [isLoadingDeckCodeOptions, setIsLoadingDeckCodeOptions] = useState<boolean>(true);

  const [isDeckChangedByUser, setIsDeckChangedByUser] = useState(false);

  // デッキの検索。デッキ名か、アイコンのポケモン名のどれかに含まれれば当たる(記録作成の選択欄と同じ)。
  // ポケモン名の一覧は、モーダルを開いてから取る。届くまではデッキ名だけで探す
  const deckSpriteNames = usePokemonSpriteNames(isOpen);

  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  /*
    recordにdeck_idとdeck_code_idがある場合、
    deck_idのDeckとdeck_code_idのDeckCodeを取得し、
    選択しているデッキ/バージョンとして指定
  */
  // 取得の有無は開いた瞬間に決まる。effect で切り替えると前の状態での描画が一度挟まるので、
  // 開閉と記録を控えておき、変わったときに描画中に切り替える
  useSyncOnChange({ isOpen, record }, () => {
    const loadable = isOpen && !!record;
    setIsLoadingDeckOptions(loadable && !!record.deck_id);
    setIsLoadingDeckCodeOptions(loadable && !!record.deck_code_id);
  });

  useEffect(() => {
    if (!isOpen || !record) return;

    const setSelectedDeck = async () => {
      try {
        const res = await fetch(`/api/decks/${record.deck_id}`, {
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

        setImageLoadedForDeck(false);
        return ret;
      } catch (error) {
        setSelectedDeckOption(null);
        console.error(error);
      } finally {
        setIsLoadingDeckOptions(false);
      }
    };

    const setSelectedDeckCode = async () => {
      try {
        const res = await fetch(`/api/deckcodes/${record.deck_code_id}`, {
          cache: "no-store",
          method: "GET",
          headers: {
            Accept: "application/json",
          },
        });

        if (!res.ok) {
          throw new Error("Failed to fetch");
        }

        const ret: DeckCodeType = await res.json();

        // 通し番号(バージョン)を求めるため、同じデッキの全バージョンを取得する
        let versionNumber: number | null = null;
        try {
          const list = await fetcherForDeckCode(`/api/decks/${ret.deck_id}/deckcodes`);
          const index = list.findIndex((dc) => dc.id === ret.id);
          if (index !== -1) versionNumber = list.length - index;
        } catch (error) {
          console.error(error);
        }

        setSelectedDeckCodeOption(convertToDeckCodeOption(ret, versionNumber));

        setImageLoadedForDeckCode(false);
        return ret;
      } catch (error) {
        setSelectedDeckCodeOption(null);
        console.error(error);
      } finally {
        setIsLoadingDeckCodeOptions(false);
      }
    };

    if (record.deck_id) setSelectedDeck();
    if (record.deck_code_id) setSelectedDeckCode();
  }, [isOpen, record]);

  /*
   *
   * デッキ選択のデータを取得
   *
   */
  const deckOptions: DeckOption[] = [];
  let deckOptionsMessage = "デッキがありません";
  {
    const { data, error, isLoading } = useSWR<DeckGetAllType, Error>(
      DECK_OPTIONS_SWR_KEY,
      fetcherForDeck,
    );

    if (error) {
      deckOptionsMessage = "エラーが発生しました";
    }

    if (isLoading) {
      deckOptionsMessage = "検索中...";
    }

    data?.map((deck: DeckData) => {
      deckOptions.push(convertToDeckOption(deck));
    });

    if (data?.length == 0) {
      deckOptionsMessage = "デッキがありません";
    }
  }

  /*
   *
   * バージョン(デッキコード)選択のデータを取得
   *
   * 選択されたデッキが変更されるたびに実施される
   *
   */
  const deckcodeOptions: DeckCodeOption[] = [];
  let deckcodeOptionsMessage = "バージョンがありません";
  const {
    data: deckcodeData,
    error: deckcodeError,
    isLoading: deckcodeLoading,
  } = useSWR<DeckCodeType[], Error>(
    selectedDeckOption ? `/api/decks/${selectedDeckOption.id}/deckcodes` : null,
    fetcherForDeckCode,
  );

  if (deckcodeError) {
    deckcodeOptionsMessage = "エラーが発生しました";
  }

  if (deckcodeLoading) {
    deckcodeOptionsMessage = "検索中...";
  }

  deckcodeData?.forEach((deckcode: DeckCodeType, index: number) => {
    deckcodeOptions.push(convertToDeckCodeOption(deckcode, deckcodeData.length - index));
  });

  if (deckcodeData?.length === 0) {
    deckcodeOptionsMessage = "対象のデッキにバージョンがありません";
  }

  /*
   *
   * deck_code_idから単体取得した直後は通し番号が不明(label: "")のため、
   * 一覧(deckcodeData)が揃っていれば正しいバージョン番号で描く
   *
   */
  const selectedDeckCodeOptionLabeled = (() => {
    if (!selectedDeckCodeOption || selectedDeckCodeOption.label !== "" || !deckcodeData) {
      return selectedDeckCodeOption;
    }

    const index = deckcodeData.findIndex((dc) => dc.id === selectedDeckCodeOption.id);
    if (index === -1) return selectedDeckCodeOption;

    return { ...selectedDeckCodeOption, label: String(deckcodeData.length - index) };
  })();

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

  /*
   *
   * recordのdeck_id/deck_code_idと選択されたデッキ/バージョンが
   * 同じである場合は変更できないようにする
   *
   */
  const isDisabled = (() => {
    // デッキが未選択、またはバージョンの取得中は変更不可
    if (!selectedDeckOption || deckcodeLoading) return true;

    // 選択されたデッキにバージョンが存在するにも関わらず、
    // バージョンが選択されていない場合は変更不可
    // (バージョンが存在しないデッキの場合は未選択のままでよい)
    if (deckcodeOptions.length > 0 && !selectedDeckCodeOption) return true;

    // 記録に設定されている使用デッキ/バージョンと選択内容が
    // 同じ場合は変更不可
    const isSameDeck = record?.deck_id === selectedDeckOption.id;
    const isSameDeckCode =
      (record?.deck_code_id ?? null) === (selectedDeckCodeOption?.id ?? null);

    return isSameDeck && isSameDeckCode;
  })();

  /*
   *
   * バージョン(デッキコード)選択のデータが変更された場合、
   * 最新のデッキコードのデータを選択されたバージョンとして設定する。
   * effect で設定すると前の選択での描画が一度挟まるので、一覧と操作の有無を控えておき
   * 変わったときに描画中に設定する
   *
   */
  //
  // ここだけ useSyncOnChange を使わない。あれは初回の描画で必ず一度呼ぶため、
  // 下の setIsLoadingDeckCodeOptions(false) が初期値(true)を打ち消してしまい、
  // 開いた直後のローディング表示が出なくなる。ここは開閉に伴う入力欄の初期化ではなく、
  // 「デッキコードが届いた」「利用者がデッキを選び直した」に反応する処理なので、
  // 初回に走らせる必要がない
  const [deckcodeSource, setDeckcodeSource] = useState({ deckcodeData, isDeckChangedByUser });
  if (
    deckcodeSource.deckcodeData !== deckcodeData ||
    deckcodeSource.isDeckChangedByUser !== isDeckChangedByUser
  ) {
    setDeckcodeSource({ deckcodeData, isDeckChangedByUser });

    if (!deckcodeData || deckcodeData.length === 0) {
      setSelectedDeckCodeOption(null);
    } else if (isDeckChangedByUser) {
      // ユーザによるデッキ選択の操作が行われる前は実行されないようにする。
      // 最新のデッキコードのデータを選択されたバージョンとして設定する
      setSelectedDeckCodeOption(
        convertToDeckCodeOption(deckcodeData[0], deckcodeData.length),
      );
      // 初期化
      setIsDeckChangedByUser(false);
    }

    setImageLoadedForDeckCode(false);
    setIsLoadingDeckCodeOptions(false);
  }

  /*
   *
   * 記録を更新する関数
   *
   */
  async function updateRecord(deckId: string, deckcodeId: string, onClose: () => void) {
    setIsUpdating(true);

    const toastId = addToast({
      title: "変更中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    const data: RecordUpdateRequestType = {
      official_event_id: record ? record.official_event_id : 0,
      tonamel_event_id: record ? record.tonamel_event_id : "",
      friend_id: record ? record.friend_id : "",
      deck_id: deckId,
      deck_code_id: deckcodeId,
      private_flg: record ? record.private_flg : true,
      ignore_stats_flg: record ? record.ignore_stats_flg : false,
      regulation_id: record ? record.regulation_id : DEFAULT_REGULATION_ID,
      tcg_meister_url: record ? record.tcg_meister_url : "",
      memo: record ? record.memo : "",
      event_date: record ? record.event_date : "",
      unofficial_event_id: record ? record.unofficial_event_id : "",
      // tag_ids は送った集合に置き換わるため、変更しない場合も現在の付与を送り直す。
      tag_ids: (record?.tags ?? []).map((tag) => tag.id),
    };

    try {
      const res = await fetch(`/api/records/${record?.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      if (toastId) {
        closeToast(toastId);
      }

      const ret: RecordUpdateResponseType = await res.json();

      addToast({
        title: "変更完了",
        description: "変更しました",
        color: "success",
        timeout: 3000,
      });

      setRecord((prev) => {
        if (!prev) return prev;

        return {
          ...prev,
          deck_id: ret.deck_id,
          deck_code_id: ret.deck_code_id,
        };
      });

      triggerNotificationsRefresh();
      // 使用デッキが変わると、新旧両方のデッキのきずなLv.が動く
      refreshKizuna();
      // 「続きを記録」バーとホームの記録中カードの使用デッキを合わせる
      refreshRecordingNow();
      // 「次に向けて」のカードも使用デッキ(名前・スプライト・コード)を出している
      void mutate(recordNextStepKey(ret.id));

      onClose();
    } catch (error) {
      console.error(error);

      const errorMessage =
        errorMessageOf(error);

      if (toastId) {
        closeToast(toastId);
      }

      addToast({
        title: "変更失敗",
        description: (
          <>
            変更に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      onClose();
    }
  }

  if (!record) {
    return;
  }

  return (
    <Modal
      isOpen={isOpen}
      size={"md"}
      placement="center"
      isDismissable={false}
      // 更新処理中(isUpdating)はESC・閉じるボタン・onOpenChange経由のクローズを無効化する
      isKeyboardDismissDisabled={isUpdating}
      hideCloseButton={isUpdating}
      onOpenChange={() => {
        if (isUpdating) return;
        onOpenChange();
      }}
      onClose={() => {
        setSelectedDeckOption(null);
        setSelectedDeckCodeOption(null);

        setImageLoadedForDeck(false);
        setImageLoadedForDeckCode(false);

        setIsLoadingDeckOptions(true);
        setIsLoadingDeckCodeOptions(true);

        setIsDeckChangedByUser(false);
        setIsUpdating(false);
      }}
      classNames={{
        base: "sm:max-w-full",
      }}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="text-lg px-3">使用したデッキを編集</ModalHeader>
            <ModalBody className="px-3 py-1 gap-3">
              <>
                <div className="flex flex-col gap-1">
                  <label
                    className="text-sm font-medium"
                    htmlFor="update-used-deck-deck"
                  >
                    デッキ
                  </label>
                  <div>
                    <WindowedSelect
                      instanceId="update-used-deck-deck"
                      inputId="update-used-deck-deck"
                      theme={reactSelectTheme}
                      windowThreshold={50}
                      minMenuHeight={330}
                      maxMenuHeight={330}
                      placeholder={
                        <div className="flex items-center gap-2">
                          <div className="text-xl">
                            <CgSearch />
                          </div>
                          {/* 読み込み中は点々の印が場所を取り、幅 340px 未満では2行に折れて欄の高さが
                              変わるので、折らせず、狭い幅では文字を一段小さくして1行に収める */}
                          <span className="whitespace-nowrap text-sm max-[339px]:text-xs">
                            デッキ名・ポケモン名で検索
                          </span>
                        </div>
                      }
                      isLoading={isLoadingDeckOptions}
                      isDisabled={isLoadingDeckOptions}
                      isClearable={true}
                      isSearchable={true}
                      noOptionsMessage={() => deckOptionsMessage}
                      options={deckOptions}
                      filterOption={(option, input) => {
                        const deck = option.data as DeckOption;
                        return matchesNameOrSprites(input, deck.name, deck.pokemon_sprites, deckSpriteNames);
                      }}
                      value={selectedDeckOption}
                      onChange={(option) => {
                        setSelectedDeckCodeOption(null);
                        setIsDeckChangedByUser(true);
                        setSelectedDeckOption(option as DeckOption);
                        setImageLoadedForDeck(false);
                        setIsLoadingDeckCodeOptions(true);
                      }}
                      menuPosition="fixed"
                      menuPortalTarget={
                        typeof document !== "undefined" ? document.body : null
                      }
                      styles={{ menuPortal: (base) => ({ ...base, zIndex: 9999 }) }}
                      menuPlacement="bottom"
                      menuShouldScrollIntoView={true}
                      onMenuClose={() => {
                        focusSinkRef.current?.focus();
                      }}
                      formatOptionLabel={(option, { context }) => {
                        const opt = option as DeckOption;
                        if (context === "menu") {
                          return (
                            <div className="text-sm truncate border-1 p-2">
                              <div className="grid min-w-0">
                                <span className="truncate">{opt.date_label}</span>

                                <div className="pl-0.5 flex items-center gap-2 min-w-0">
                                  <DeckSprites sprites={opt.pokemon_sprites} size={28} />
                                  <span className="truncate">{opt.name}</span>
                                  {opt.is_favorited && (
                                    <LuStar
                                      aria-label="お気に入り"
                                      className="shrink-0 fill-current text-sm text-amber-500"
                                    />
                                  )}
                                </div>

                                <span className="pt-1">
                                  <div className="relative w-full aspect-2/1 overflow-hidden">
                                    {!imageLoadedForDeck && (
                                      <PulseSkeleton className="absolute inset-0 rounded-lg" />
                                    )}
                                    <Image
                                      radius="none"
                                      shadow="none"
                                      alt={
                                        opt.latest_deck_code?.code || "デッキコードなし"
                                      }
                                      src={
                                        opt.latest_deck_code?.code
                                          ? deckImageUrl(opt.latest_deck_code.code)
                                          : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                                      }
                                      className="w-full h-full object-cover"
                                      onLoad={() => setImageLoadedForDeck(true)}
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
                            <span className="truncate">{opt.name}</span>
                            {opt.is_favorited && (
                              <LuStar
                                aria-label="お気に入り"
                                className="shrink-0 fill-current text-sm text-amber-500"
                              />
                            )}
                          </div>
                        );
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    className="text-sm font-medium"
                    htmlFor="update-used-deck-version"
                  >
                    バージョン
                  </label>
                  <div>
                    <Select
                      instanceId="update-used-deck-version"
                      inputId="update-used-deck-version"
                      theme={reactSelectTheme}
                      minMenuHeight={270}
                      maxMenuHeight={270}
                      placeholder={
                        <div className="flex items-center gap-2">
                          <span className="text-sm">バージョン</span>
                        </div>
                      }
                      isLoading={isLoadingDeckCodeOptions}
                      isDisabled={isLoadingDeckCodeOptions || !selectedDeckOption}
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
                      styles={{ menuPortal: (base) => ({ ...base, zIndex: 9999 }) }}
                      menuPlacement="bottom"
                      menuShouldScrollIntoView={true}
                      formatOptionLabel={(option, { context }) => {
                        if (context === "menu") {
                          return (
                            <div className="text-sm truncate border-1 p-2">
                              <div className="grid">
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
                                  <div className="relative w-full aspect-2/1">
                                    {!imageLoadedForDeckCode && (
                                      <PulseSkeleton className="absolute inset-0 rounded-lg" />
                                    )}
                                    <Image
                                      radius="none"
                                      shadow="none"
                                      alt={option.code}
                                      src={deckImageUrl(option.code)}
                                      className=""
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

                <div className="relative w-full aspect-2/1">
                  {!imageLoadedForDeckCode && (
                    <PulseSkeleton className="absolute inset-0 rounded-lg" />
                  )}
                  <Image
                    radius="sm"
                    shadow="none"
                    alt={
                      selectedDeckCodeOption
                        ? selectedDeckCodeOption.code
                        : "デッキコードなし"
                    }
                    src={
                      selectedDeckCodeOption
                        ? deckImageUrl(selectedDeckCodeOption.code)
                        : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                    }
                    className="z-0"
                    //onLoad={() => {}}
                    onError={() => {}}
                  />
                </div>
                {/* セレクターを閉じたときのフォーカス受け皿（キーボードを閉じるために使用） */}
                <div
                  ref={focusSinkRef}
                  tabIndex={-1}
                  className="sr-only"
                  aria-hidden="true"
                />
              </>
            </ModalBody>
            <ModalFooter>
              <Button
                color="default"
                variant="solid"
                isDisabled={isUpdating}
                onPress={onClose}
                className="font-bold"
              >
                戻る
              </Button>
              <Button
                color="success"
                variant="solid"
                isDisabled={
                  isUpdating ||
                  isDisabled ||
                  isLoadingDeckOptions ||
                  isLoadingDeckCodeOptions
                }
                onPress={() => {
                  updateRecord(
                    selectedDeckOption ? selectedDeckOption.id : "",
                    selectedDeckCodeOption ? selectedDeckCodeOption.id : "",
                    onClose,
                  );
                }}
                className="text-white font-bold"
              >
                変更
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

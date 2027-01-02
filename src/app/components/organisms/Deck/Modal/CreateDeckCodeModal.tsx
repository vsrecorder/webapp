import { useEffect, useState, SetStateAction, Dispatch } from "react";

import { ModalContent, ModalHeader, ModalBody, ModalFooter } from "@heroui/react";
import { Button } from "@heroui/react";
import { Input } from "@heroui/react";
import { Textarea } from "@heroui/react";
//import { Checkbox } from "@heroui/react";
import { Image } from "@heroui/react";
import { Link } from "@heroui/react";

import { addToast, closeToast } from "@heroui/react";

import PulseSkeleton from "@app/components/molecules/Skeleton/PulseSkeleton";
import { Modal } from "@app/components/atoms/AppModal";
import DeckCardDiff from "@app/components/organisms/Deck/DeckCardDiff";
import VersionSpriteField from "@app/components/organisms/Deck/VersionSpriteField";

import { DeckGetByIdResponseType } from "@app/types/deck";
import { DeckCodeType, DeckCodeCreateRequestType } from "@app/types/deck_code";
import { DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { applyLatestVersionSprites } from "@app/utils/deckSprite";
import TagSelectorAccordion from "@app/components/organisms/Tag/TagSelectorAccordion";
import { scrollIntoViewAfterKeyboard } from "@app/utils/keyboard";
import { normalizeDeckCode } from "@app/utils/deckCode";
import { refreshKizuna } from "@app/utils/kizunaClient";
import { refreshPrefetchedPages } from "@app/utils/routerCacheClient";
import { forgetDeckOptions } from "@app/utils/deckOptionsClient";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import { useAddDeckCodeToCache } from "@app/hooks/useDeckCodes";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";

const DECK_CODE_LENGTH = 20;
const DECK_CODE_CHECK_DEBOUNCE_MS = 500;

type Props = {
  deck: DeckGetByIdResponseType | null;
  setDeck: Dispatch<SetStateAction<DeckGetByIdResponseType | null>>;
  deckcode: DeckCodeType | null;
  setDeckCode: Dispatch<SetStateAction<DeckCodeType | null>>;
  isOpen: boolean;
  onOpenChange: () => void;
};

export default function CreateDeckCodeModal({
  deck,
  setDeck,
  deckcode,
  setDeckCode,
  isOpen,
  onOpenChange,
}: Props) {
  // 作成後にバージョン件数(ShowDeckModal の「◯件」など)を取り直すため
  const addDeckCodeToCache = useAddDeckCodeToCache();

  const [imageLoaded, setImageLoaded] = useState(false);
  const [newdeckcode, setNewDeckCode] = useState<string>("");
  const [memo, setMemo] = useState<string>("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  // このバージョンに設定するスプライト(空なら未設定＝デッキのスプライトを表示)
  const [sprites, setSprites] = useState<DeckPokemonSpriteType[]>([]);
  // タグ管理中は「閉じる」「作成」やモーダルのクローズを無効化する
  const [isTagManaging, setIsTagManaging] = useState<boolean>(false);
  //const [isSelected, setIsSelected] = useState<boolean>(false);
  // 外部API(deckIDCheck.php)で確認した結果。どのコードの結果かも持ち、入力中のコードと
  // 一致するときだけ使う(確認中は前回同様、有効扱いのまま待つ)
  const [deckCodeCheck, setDeckCodeCheck] = useState<{ code: string; valid: boolean } | null>(
    null,
  );
  const [isDisabled, setIsDisabled] = useState<boolean>(false);

  /*
    デッキコードが有効かどうか。
    未入力は有効(エラーを出さない)、デッキコードは必ず20桁なので桁数が違う時点で
    問い合わせるまでもなく無効、20桁なら外部APIの確認結果に従う
  */
  const isValidedDeckCode = !newdeckcode
    ? true
    : newdeckcode.length !== DECK_CODE_LENGTH
      ? false
      : deckCodeCheck?.code === newdeckcode
        ? deckCodeCheck.valid
        : true;

  /*
    20桁のデッキコードを外部APIで確認する
  */
  useEffect(() => {
    if (!newdeckcode || newdeckcode.length !== DECK_CODE_LENGTH) return;

    let cancelled = false;

    const checkDeckCode = async () => {
      try {
        const formData = new FormData();
        formData.append("deckID", newdeckcode);

        const res = await fetch("https://www.pokemon-card.com/deck/deckIDCheck.php", {
          method: "POST",
          headers: {},
          body: formData,
        });

        const data = await res.json();
        if (!cancelled) {
          setDeckCodeCheck({ code: newdeckcode, valid: data.result === 1 });
        }
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          setDeckCodeCheck({ code: newdeckcode, valid: false });
        }
      }
    };

    // 入力が落ち着くまで外部APIへの問い合わせを遅らせる
    const timerId = setTimeout(checkDeckCode, DECK_CODE_CHECK_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [newdeckcode]);

  // 新しいバージョンは、元にした(最新)バージョンのタグを引き継いで初期選択する。
  // モーダルを開くたびに、継承元 deckcode の付与タグでタグ選択状態を初期化する。
  // 継承元が無い(最初のバージョン)ときはデッキのタグで始める。作ったバージョンのタグで
  // デッキのタグが置き換わる(サーバが揃える。core-apiserver の syncDeckTagsWithCreatedVersion)ので、
  // 空で始めると、デッキ登録時に付けたタグが最初のバージョンを作っただけで消えてしまう。
  // バージョンの無いデッキは latest_deck_code に id の空のものを持つことがあるため、id で見分ける。
  // effect で初期化すると前回の選択での描画が一度挟まるので、前回の値を控えて描画中に初期化する
  //
  // スプライトも同じく、元にしたバージョンの設定を引き継ぐ(その場で変えられる)。
  // 元のバージョンが未設定なら空のまま始める。デッキのスプライトで埋めると、作っただけで
  // 「デッキと同じスプライトをバージョンに固定」してしまい、あとでデッキのスプライトを
  // 変えてもこのバージョンに反映されなくなる(未設定ならデッキのスプライトが表示される)。
  //
  // deckcode はオブジェクトそのものではなく id で見る。一覧は戻ったあとに取り直してカードへ
  // 同じバージョンの新しいオブジェクトを渡すので、参照で見ると、開いて選んでいる途中に
  // 取り直しが届いた時点で、選んだタグやスプライトが元へ戻る。元にするバージョンが変わったときは
  // id が変わるので入れ直す。
  useSyncOnChange({ isOpen, deckcodeId: deckcode?.id ?? null }, () => {
    if (isOpen) {
      const initialTags = deckcode?.id ? deckcode.tags : deck?.tags;
      setTagIds((initialTags ?? []).map((tag) => tag.id));
      setSprites(deckcode?.pokemon_sprites ?? []);
    }
  });

  if (!deck) {
    return;
  }

  const createNewDeckCode = async (onClose: () => void) => {
    const data: DeckCodeCreateRequestType = {
      deck_id: deck.id,
      code: newdeckcode,
      private_code_flg: true,
      //private_code_flg: isSelected,
      memo: memo,
      tag_ids: tagIds,
      pokemon_sprites: sprites,
    };

    setIsDisabled(true);

    const toastId = addToast({
      title: "新しいバージョンを作成中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    // サーバへの保存が済んだか。済んだあとの後処理で例外が出た場合は、開いたままにしない
    // (もう一度押すと、同じバージョンが二重に作られるため)
    let saved = false;
    // 完了のトーストを出したか(後処理の例外で、完了をもう一度出さないため)
    let announced = false;

    try {
      const res = await fetch(`/api/deckcodes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      saved = true;

      const created: DeckCodeType = await res.json();
      // スプライトを返さない古いバックエンドでは、送った内容をそのまま表示に使う
      const ret: DeckCodeType = {
        ...created,
        pokemon_sprites: created.pokemon_sprites ?? sprites,
      };

      if (toastId) {
        closeToast(toastId);
      }

      addToast({
        title: "新しいバージョンの作成が完了",
        description: "新しいバージョンを作成しました",
        color: "success",
        timeout: 3000,
      });

      announced = true;

      // 件数を出している側と記録詳細は SWR キャッシュを見ているので、新しいバージョンを足して取り直す。
      // setDeckCode より先に行う: 記録詳細では setDeckCode が記録の使用バージョンを付け替えるので、
      // その時点でキャッシュに新しいバージョンが居ないと、スプライトが一度デッキのものへ切り替わる
      addDeckCodeToCache(deck.id, ret);

      // 作ったバージョンが最新になる。デッキのスプライトと最新バージョンのスプライトは常に揃える
      // (サーバが揃えている。usecase/deck_sprite_sync.go)ので、手元のデッキにも当てる。
      // デッキが持つ最新バージョンも入れ替える(デッキ詳細はデッキが差し替わるたびに、
      // 表示中のバージョンをここから入れ直す)
      // タグも同じく、デッキのタグを作ったバージョンのタグで置き換える(サーバが揃えている。
      // usecase/deck_code.go の syncDeckTagsWithCreatedVersion)。空でも置き換える(タグを外した結果)。
      // 応答にタグが無い(想定外の形)ときだけ手元のまま残す
      const applied = applyLatestVersionSprites(deck.pokemon_sprites, [], ret.id, ret.pokemon_sprites);
      setDeck((prev) =>
        prev && prev.id === deck.id
          ? {
              ...prev,
              pokemon_sprites: applied ? applied.deckSprites : prev.pokemon_sprites,
              tags: ret.tags ?? prev.tags,
              latest_deck_code: ret,
            }
          : prev,
      );

      setDeckCode(ret);

      // バージョンの数(調整の跡)できずなLv.が動く
      refreshKizuna();
      // 先読みしたホームの相棒デッキ(スプライト・きずなLv.)・バッジには作る前の描画が残っているので捨てる
      refreshPrefetchedPages();
      // 記録の作成の使用デッキの選択肢は、最新バージョンを持っている
      forgetDeckOptions();

      onClose();
    } catch (error) {
      console.error(error);

      const errorMessage =
        errorMessageOf(error);

      if (toastId) {
        closeToast(toastId);
      }

      if (saved) {
        // 保存は済んでいる。「失敗」と出すと押し直され、二重に登録・作成される
        // (対戦結果の追加と同じ方針)。完了をまだ出していなければ出し、画面に出ないときは
        // 読み込み直すよう添える
        if (!announced) {
          addToast({
            title: "新しいバージョンの作成が完了",
            description: "新しいバージョンを作成しました。画面に反映されないときは、読み込み直してください",
            color: "success",
            timeout: 5000,
          });
        }
        onClose();
        return;
      }

      addToast({
        title: "新しいバージョンの作成に失敗",
        description: (
          <>
            新しいバージョンの作成に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      // 失敗時は閉じない。入力内容を保持したまま、そのまま再送できるようにする
      // (閉じると、閉じたときの後始末が入力を初期値に戻してしまい、デッキコード・メモ・タグ・アイコンを入れ直すことになる)。
      setIsDisabled(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      size={"sm"}
      placement="center"
      // キーボード表示などで可視領域より背が高くなったとき、モーダル全体が画面から
      // はみ出さないよう base に最大高を与え、はみ出す分は body 内スクロールにする
      scrollBehavior="inside"
      // 処理中(isDisabled)はESC・閉じるボタン・onOpenChange経由のクローズを無効化する。
      // タグ管理中(isTagManaging)は塞がない: 管理モードは「×で削除できる」表示に変わるだけで、
      // 削除は確認を挟んで即時反映されるため、閉じても失われる編集が無い
      // (閉じたときに onClose が管理モードも解除する)
      isKeyboardDismissDisabled={isDisabled}
      hideCloseButton={isDisabled}
      onOpenChange={() => {
        if (isDisabled) return;
        onOpenChange();
      }}
      isDismissable={false}
      onClose={() => {
        setIsDisabled(false);
        setDeckCodeCheck(null);

        setNewDeckCode("");
        setMemo("");
        setTagIds([]);
        setSprites([]);
        setIsTagManaging(false);
        //setIsSelected(false);
      }}
      classNames={{
        // scrollBehavior="inside" 既定の max-h(100%-8rem) は特にキーボード表示中に
        // 窮屈なため、余白を 3rem まで縮めてモーダルを大きく使う
        base: "sm:max-w-full max-h-[calc(100%-2rem)]",
      }}
    >
      <ModalContent>
        {/* ヘッダー/ボディ/フッターは base(flex-col) の直下に置く。
            div で包むと body の高さ制約が効かず、内部スクロールが機能しない */}
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1 px-3">
              新しいバージョンを作成
            </ModalHeader>
            <ModalBody className="px-3 py-1 overflow-y-auto">
              {/* 元にしたバージョンのアイコンを引き継いで始める。相棒を入れ替えたときはここで変える。
                  デッキコードの入力欄より上に置く */}
              <VersionSpriteField
                value={sprites}
                onChange={setSprites}
                deckSprites={deck.pokemon_sprites}
                isDisabled={isDisabled}
                syncsDeck
              />

              <div className="flex flex-col gap-2">
                <Input
                  isRequired
                  isDisabled={isDisabled}
                  isInvalid={!isValidedDeckCode}
                  errorMessage="有効なデッキコードを貼り付けてください"
                  type="text"
                  // 英数字のコード。先頭の大文字化・自動修正を止める(iOS は勝手に書き換える)
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  autoComplete="off"
                  label="デッキコード"
                  labelPlacement="outside"
                  placeholder={
                    deckcode && deckcode.code ? deckcode.code : "デッキコードを貼り付け"
                  }
                  value={newdeckcode}
                  // 貼り付け時に紛れ込む空白・改行・全角文字を吸収する(そのままだと桁数チェックで弾かれる)
                  onChange={(e) => setNewDeckCode(normalizeDeckCode(e.target.value))}
                  onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
                />

                {/*
                <Checkbox
                  name="create-deck-code-private"
                  isDisabled={newdeckcode == "" || isDisabled}
                  //isDisabled={newdeckcode == "" || !isValidedDeckCode || isDisabled}
                  defaultSelected={false}
                  size={"sm"}
                  isSelected={isSelected}
                  onValueChange={setIsSelected}
                >
                  デッキコードを非公開にする
                </Checkbox>
                */}

                <div className="relative w-full aspect-2/1">
                  {!imageLoaded && <PulseSkeleton className="absolute inset-0 rounded-lg" />}
                  <Image
                    radius="sm"
                    shadow="none"
                    alt={newdeckcode ? newdeckcode : "デッキコードなし"}
                    src={
                      isValidedDeckCode && newdeckcode
                        ? `https://www.pokemon-card.com/deck/deckView.php/deckID/${newdeckcode}.png`
                        : deckcode
                          ? `https://www.pokemon-card.com/deck/deckView.php/deckID/${deckcode.code}.png`
                          : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                    }
                    className={isValidedDeckCode && newdeckcode ? "" : "grayscale"}
                    onLoad={() => setImageLoaded(true)}
                    onError={() => {}}
                  />
                </div>

                {deckcode?.code ? (
                  <div className="-translate-y-2">
                    <Link
                      isExternal
                      showAnchorIcon
                      underline="always"
                      href={`https://www.pokemon-card.com/deck/deck.html?deckID=${deckcode.code}`}
                      className="pl-1 text-tiny"
                    >
                      [{deckcode.code}] から新しいデッキコードを作成
                    </Link>
                  </div>
                ) : (
                  <div className="-translate-y-2">
                    <Link
                      isExternal
                      showAnchorIcon
                      underline="always"
                      href={`https://www.pokemon-card.com/deck/deck.html`}
                      className="pl-1 text-tiny"
                    >
                      新しいデッキコードを作成
                    </Link>
                  </div>
                )}
              </div>

              {deckcode?.code ? (
                // 差分未表示(中身が溢れない)ときに overflow-y-auto を付けたままにすると、
                // この領域に指を置いたスワイプが iOS で殺されモーダルがスクロールできなくなる
                <div
                  className={
                    newdeckcode && isValidedDeckCode ? "h-30 overflow-y-auto" : "h-30"
                  }
                >
                  {newdeckcode && isValidedDeckCode ? (
                    <DeckCardDiff
                      current_code={newdeckcode}
                      previous_code={deckcode.code}
                    />
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="pb-0.5 pr-0">
                        <div className="font-bold text-tiny pb-1">追加されたカード</div>
                        <div className="pl-1 pb-1 flex flex-wrap gap-1">
                          <div className="h-5.5" />
                        </div>
                      </div>
                      <div className="pb-0.5 pr-0">
                        <div className="font-bold text-tiny pb-1">削除されたカード</div>
                        <div className="pl-1 pb-1 flex flex-wrap gap-1">
                          <div className="h-5.5" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <></>
              )}

              <Textarea
                size="md"
                isDisabled={isDisabled}
                label="メモ"
                placeholder="このバージョンのメモを残そう"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
              />

              {/* タグ選択はモーダルの一番下に、たたんだアコーディオンで置く */}
              {!isDisabled && (
                <TagSelectorAccordion
                  selectedTagIds={tagIds}
                  onChange={setTagIds}
                  title="このバージョンにタグを付ける"
                  onManageModeChange={setIsTagManaging}
                  keepsModalSize
                />
              )}
            </ModalBody>
            <ModalFooter className="pt-3 pb-3 ">
              <Button
                color="default"
                variant="solid"
                isDisabled={isDisabled}
                onPress={() => {
                  onClose();
                }}
                className="font-bold"
              >
                閉じる
              </Button>
              <Button
                color="primary"
                variant="solid"
                isDisabled={
                  !isValidedDeckCode || !newdeckcode || isDisabled || isTagManaging
                }
                onPress={() => {
                  createNewDeckCode(onClose);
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
  );
}

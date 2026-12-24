import useSWR from "swr";

import { useState, SetStateAction, Dispatch } from "react";

import { ModalContent, ModalHeader, ModalBody, ModalFooter } from "@heroui/react";
import { Button } from "@heroui/react";
import { Input } from "@heroui/react";
//import { Checkbox } from "@heroui/react";
import { addToast, closeToast } from "@heroui/react";
import { useDisclosure } from "@heroui/react";

import { Modal } from "@app/components/atoms/AppModal";
import PokemonSpriteModal from "@app/components/organisms/Match/Modal/PokemonSpriteModal";

import { PokemonSpriteType, DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import { getDeckSpriteBySlot, sameSprites } from "@app/utils/deckSprite";
import { notifyDeckCodeSpritesChanged } from "@app/utils/deckCodeSpriteClient";
import { refreshRecordingNow } from "@app/utils/recordingNowClient";
import { forgetDeckOptions } from "@app/utils/deckOptionsClient";
import { useRevalidateDeckCodes } from "@app/hooks/useDeckCodes";
import { DeckCodeType } from "@app/types/deck_code";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import TagSelector from "@app/components/organisms/Tag/TagSelector";

// 2つの文字列配列が「順序も含めて」同じかを判定する。タグ付与の変更検知に使う。
// タグは付与順(position)で表示するため、集合が同じでも並べ替えは変更として扱う。
function sameStringList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

import {
  DeckUpdateRequestType,
  DeckGetByIdResponseType,
  DeckUpdateResponseType,
} from "@app/types/deck";
import { scrollIntoViewAfterKeyboard } from "@app/utils/keyboard";
import { MAX_DECK_NAME_LENGTH, countTextLength } from "@app/utils/textLength";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";

async function fetcherForPokemonSprites(url: string) {
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
    },
  });

  // 失敗レスポンスのボディをそのまま返すと、配列前提のfind/mapが例外になりページ全体が落ちる
  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  const ret: PokemonSpriteType[] = await res.json();

  return ret;
}

type Props = {
  deck: DeckGetByIdResponseType | null;
  setDeck: Dispatch<SetStateAction<DeckGetByIdResponseType | null>>;
  // 表示中のバージョンを別に持っている画面(デッキ一覧のモーダル)が渡す。デッキのスプライトを
  // 変えると最新バージョンのスプライトも同じになるので、表示中がそのバージョンなら追随させる
  setDeckCode?: Dispatch<SetStateAction<DeckCodeType | null>>;
  isOpen: boolean;
  onOpenChange: () => void;
};

export default function UpdateDeckModal({
  deck,
  setDeck,
  setDeckCode,
  isOpen,
  onOpenChange,
}: Props) {
  const revalidateDeckCodes = useRevalidateDeckCodes();

  const [newDeckName, setNewDeckName] = useState<string>("");
  /*
  const [isSelectedPrivate, setIsSelectedPrivate] = useState<boolean>(
    deck ? deck.private_flg : false,
  );
  */
  const [isDisabled, setIsDisabled] = useState<boolean>(false);
  // タグ管理中は「閉じる」「保存」やモーダルのクローズを無効化する
  const [isTagManaging, setIsTagManaging] = useState<boolean>(false);

  const [sprite1, setSprite1] = useState<PokemonSpriteType | null>(null);
  const [sprite2, setSprite2] = useState<PokemonSpriteType | null>(null);
  const [activeSpriteSlot, setActiveSpriteSlot] = useState<1 | 2>(1);

  const [tagIds, setTagIds] = useState<string[]>([]);

  const {
    isOpen: isSpriteOpen,
    onOpen: onSpriteOpen,
    onOpenChange: onSpriteOpenChange,
  } = useDisclosure();

  // ポケモンのアイコン一覧を取得（初期スプライトの解決に使用）
  const { data: pokemonSpritesData } = useSWR<PokemonSpriteType[], Error>(
    "/api/pokemon-sprites",
    fetcherForPokemonSprites,
  );

  // モーダルを開くたびに、デッキの現在の内容で入力欄を完全同期する。
  // アイコンが外れたスロットは null に戻す。ここで空スロットをクリアしないと、
  // 更新後(スプライト削除後)の再オープン時に、削除済みアイコンが残ったまま表示される。
  // source に isOpen を含めないと、deck の参照が変わらない再オープンでは同期が走らず、
  // resetToDefaults が復元した古い状態が残ってしまう。
  // デッキ名はかつてここで isOpen を見ておらず、deck が既にある状態でマウントされる
  // 経路(ShowDeckModal は createLazyModal 経由で、開いた瞬間にマウントされる)では
  // 同期が一度も走らなかった。入力欄が空のまま更新でき、name が空のリクエストが飛んで
  // 上流が400を返していた
  //
  // デッキ名とタグの source に pokemonSpritesData を混ぜないこと。アイコン一覧は SWR で
  // 取っていて再検証で参照が変わりうるため、混ぜると入力中に名前や選択タグが
  // 巻き戻る余地ができる。
  //
  // deck もオブジェクトそのものではなく id で見る。一覧は戻ったあとに取り直してカードへ
  // 同じデッキの新しいオブジェクトを渡すので、参照で見ると、開いて入力している途中に
  // 取り直しが届いた時点で、入力した名前やタグが消える。デッキが届いたとき(null → あり)と
  // 別のデッキになったときは id が変わるので入れ直す。
  useSyncOnChange({ isOpen, deckId: deck?.id ?? null }, () => {
    if (!isOpen || !deck) return;

    setNewDeckName(deck.name);
    setTagIds((deck.tags ?? []).map((tag) => tag.id));
  });

  // アイコンは一覧(pokemonSpritesData)が届いてから解決する。
  // 届いた時点で source が変わり、もう一度走る
  useSyncOnChange({ isOpen, deck, pokemonSpritesData }, () => {
    if (!isOpen || !deck || !pokemonSpritesData) return;

    setSprite1(
      pokemonSpritesData.find(
        (s) => s.id === getDeckSpriteBySlot(deck.pokemon_sprites, 1)?.id,
      ) ?? null,
    );
    setSprite2(
      pokemonSpritesData.find(
        (s) => s.id === getDeckSpriteBySlot(deck.pokemon_sprites, 2)?.id,
      ) ?? null,
    );
  });

  if (!deck) {
    return;
  }

  const hasChanges =
    newDeckName !== deck.name ||
    (sprite1?.id ?? null) !==
      (getDeckSpriteBySlot(deck.pokemon_sprites, 1)?.id ?? null) ||
    (sprite2?.id ?? null) !== (getDeckSpriteBySlot(deck.pokemon_sprites, 2)?.id ?? null) ||
    !sameStringList(
      tagIds,
      (deck.tags ?? []).map((tag) => tag.id),
    );

  const newDeckNameLength = countTextLength(newDeckName.trim());
  // 上限を超えたまま・空のままではAPIが400を返すため、更新ボタンを押せないようにする
  const isNewDeckNameTooLong = newDeckNameLength > MAX_DECK_NAME_LENGTH;
  const isNewDeckNameEmpty = newDeckName.trim() === "";

  const resetToDefaults = () => {
    setNewDeckName(deck.name);
    setSprite1(
      pokemonSpritesData?.find(
        (s) => s.id === getDeckSpriteBySlot(deck.pokemon_sprites, 1)?.id,
      ) ?? null,
    );
    setSprite2(
      pokemonSpritesData?.find(
        (s) => s.id === getDeckSpriteBySlot(deck.pokemon_sprites, 2)?.id,
      ) ?? null,
    );
    setTagIds((deck.tags ?? []).map((tag) => tag.id));
  };

  const updateDeck = async (onClose: () => void) => {
    // position(1/2)を必ず付与してスロットを固定する。1枠目が空でも2枠目は
    // position:2 のまま保存されるため、再オープン時にスロットが化けない。
    const pokemon_sprites: DeckPokemonSpriteType[] = [];

    if (sprite1) {
      pokemon_sprites.push({
        id: sprite1.id,
        position: 1,
      });
    }

    if (sprite2) {
      pokemon_sprites.push({
        id: sprite2.id,
        position: 2,
      });
    }

    const data: DeckUpdateRequestType = {
      name: newDeckName,
      private_flg: true,
      //private_flg: isSelectedPrivate,
      pokemon_sprites: pokemon_sprites,
      tag_ids: tagIds,
    };

    setIsDisabled(true);

    const toastId = addToast({
      title: "デッキ情報を更新中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    // サーバへの保存が済んだか。済んだあとの後処理で例外が出た場合は、開いたままにしない
    // (保存は済んでいるので、開いたままだと「失敗したのに反映されている」ように見える)
    let saved = false;
    // 完了のトーストを出したか(後処理の例外で、完了をもう一度出さないため)
    let announced = false;

    try {
      // URLの末尾に "/" を付けない。Next.js(trailingSlash: false)は
      // /api/decks/<id>/ を /api/decks/<id> へ308でリダイレクトするので、
      // 付けると毎回リダイレクトを1往復ぶん余計に踏む。
      const res = await fetch(`/api/decks/${deck.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      saved = true;

      const ret: DeckUpdateResponseType = await res.json();

      if (toastId) {
        closeToast(toastId);
      }

      addToast({
        title: "デッキ情報の更新が完了",
        description: "デッキ情報を更新しました",
        color: "success",
        timeout: 3000,
      });

      announced = true;
      // 記録の作成の使用デッキの選択肢に、変える前の名前・スプライトを残さない
      forgetDeckOptions();

      setDeck({
        ...ret,
        name: newDeckName,
      });

      /*
       * デッキのタグ・スプライトと最新バージョンのそれは常に揃える。サーバは最新バージョンの
       * タグをデッキと同じものへ置き換え(usecase/deck_tag_sync.go)、スプライトも最新バージョンに
       * 設定があれば置き換えて返す(usecase/deck_sprite_sync.go)。
       * 変わっていたら、そのバージョンを出している場所(表示中のバージョン・バージョン履歴・
       * 記録一覧のカードなど)へ行き渡らせる。
       */
      // バージョンのスプライトの変更を知らせたか(知らせると「記録中」の取り直しも済む)
      let notified = false;
      const latest = ret.latest_deck_code;
      const previous = deck.latest_deck_code;
      if (latest?.id && previous?.id === latest.id) {
        const spritesChanged = !sameSprites(previous.pokemon_sprites, latest.pokemon_sprites);
        // 応答の最新バージョンにタグが無い(想定外の形)ときは、変わっていないものとして扱う
        const tagsChanged =
          !!latest.tags &&
          !sameStringList(
            (previous.tags ?? []).map((tag) => tag.id),
            latest.tags.map((tag) => tag.id),
          );

        if (spritesChanged || tagsChanged) {
          const sprites = latest.pokemon_sprites ?? [];
          setDeckCode?.((prev) =>
            prev && prev.id === latest.id
              ? {
                  ...prev,
                  pokemon_sprites: spritesChanged ? sprites : prev.pokemon_sprites,
                  tags: tagsChanged ? latest.tags : prev.tags,
                }
              : prev,
          );
          revalidateDeckCodes(deck.id);
          // 記録一覧のカードなどはバージョンのスプライトだけを見ている(タグは出していない)
          if (spritesChanged) {
            notifyDeckCodeSpritesChanged({ id: latest.id, pokemon_sprites: sprites });
            notified = true;
          }
        }
      }

      // このデッキを使っている記録中の表示(「続きを記録」バーとホームの記録中カード)の
      // デッキ名・スプライトを合わせる
      if (!notified) refreshRecordingNow();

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
            title: "デッキ情報の更新が完了",
            description: "デッキ情報を更新しました。画面に反映されないときは、読み込み直してください",
            color: "success",
            timeout: 5000,
          });
        }
        onClose();
        return;
      }

      addToast({
        title: "デッキ情報の更新に失敗",
        description: (
          <>
            デッキ情報の更新に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      // 失敗時は閉じない。入力内容を保持したまま、そのまま再送できるようにする
      // (閉じると、閉じたときの後始末が入力を初期値に戻してしまい、デッキ名・アイコン・タグを入れ直すことになる)。
      setIsDisabled(false);
    }
  };

  return (
    <>
      <Modal
        size={"sm"}
        placement="center"
        // キーボード表示などで可視領域より背が高くなったとき、モーダル全体が画面から
        // はみ出さないよう base に最大高を与え、はみ出す分は body 内スクロールにする
        scrollBehavior="inside"
        isOpen={isOpen}
        isDismissable={false}
        // 処理中(isDisabled)はESC・閉じるボタン・onOpenChange経由のクローズを無効化する。
        // タグ管理中(isTagManaging)は塞がない: 管理モードは「×で削除できる」表示に変わるだけで、
        // 削除は確認を挟んで即時反映されるため、閉じても失われる編集が無い
        // (閉じたときに onClose で管理モードも解除する)
        isKeyboardDismissDisabled={isDisabled}
        hideCloseButton={isDisabled}
        onOpenChange={() => {
          if (isDisabled) return;
          onOpenChange();
        }}
        onClose={() => {
          setIsDisabled(false);
          setIsTagManaging(false);
          resetToDefaults();
        }}
        classNames={{
          // scrollBehavior="inside" 既定の max-h(100%-8rem) は特にキーボード表示中に
          // 窮屈なため、余白を 3rem まで縮めてモーダルを大きく使う
          base: "sm:max-w-full max-h-[calc(100%-3rem)]",
        }}
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="text-lg px-3">デッキ情報を更新</ModalHeader>
              <ModalBody className="px-3 py-1 gap-3">
                {/* スプライト2枚 */}
                <div className="flex items-center gap-0">
                  {([1, 2] as const).map((slot) => {
                    const sprite = slot === 1 ? sprite1 : sprite2;
                    return (
                      <div
                        key={slot}
                        className={`shrink-0 ${isDisabled ? "" : "cursor-pointer"}`}
                        onClick={() => {
                          if (isDisabled) return;
                          setActiveSpriteSlot(slot);
                          onSpriteOpen();
                        }}
                      >
                        <PokemonSprite
                          id={sprite?.id}
                          size={48}
                          className={isDisabled ? "contrast-0" : ""}
                        />
                      </div>
                    );
                  })}
                </div>

                <Input
                  isRequired
                  isDisabled={isDisabled}
                  type="text"
                  label="デッキ名"
                  labelPlacement="outside"
                  placeholder={deck.name}
                  value={newDeckName}
                  onChange={(e) => setNewDeckName(e.target.value)}
                  onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
                  isInvalid={isNewDeckNameTooLong || isNewDeckNameEmpty}
                  errorMessage={
                    isNewDeckNameEmpty
                      ? "デッキ名を入力してください"
                      : `デッキ名は${MAX_DECK_NAME_LENGTH}文字以内で入力してください（現在${newDeckNameLength}文字）`
                  }
                  description={`${newDeckNameLength}/${MAX_DECK_NAME_LENGTH}文字`}
                />

                {/*
                <Checkbox
                  isDisabled={isDisabled}
                  defaultSelected={false}
                  size={"sm"}
                  isSelected={isSelectedPrivate}
                  onValueChange={setIsSelectedPrivate}
                >
                  デッキ情報を非公開にする
                </Checkbox>
                */}

                {/* タグ選択はモーダルの一番下に置く */}
                {!isDisabled && (
                  <TagSelector
                    selectedTagIds={tagIds}
                    onChange={setTagIds}
                    // 付与済みチップをタグ一覧の到着より先に描くため、デッキが持っているタグを渡す
                    knownTags={deck?.tags ?? undefined}
                    onManageModeChange={setIsTagManaging}
                  />
                )}
              </ModalBody>
              <ModalFooter>
                <Button
                  color="default"
                  variant="solid"
                  isDisabled={isDisabled}
                  onPress={() => {
                    resetToDefaults();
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
                    !hasChanges ||
                    isNewDeckNameTooLong ||
                    isNewDeckNameEmpty ||
                    isDisabled ||
                    isTagManaging
                  }
                  onPress={() => {
                    updateDeck(onClose);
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

      <PokemonSpriteModal
        pokemonSprite1={sprite1}
        setPokemonSprite1={setSprite1}
        pokemonSprite2={sprite2}
        setPokemonSprite2={setSprite2}
        isOpen={isSpriteOpen}
        onOpenChange={onSpriteOpenChange}
        initialActiveSlot={activeSpriteSlot}
      />
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Image,
  Link,
  useDisclosure,
  addToast,
  closeToast,
} from "@heroui/react";
import { LuLayers } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import PulseSkeleton from "@app/components/molecules/Skeleton/PulseSkeleton";
import { Modal } from "@app/components/atoms/AppModal";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import PokemonSpriteModal from "@app/components/organisms/Match/Modal/PokemonSpriteModal";

import { DeckCreateRequestType, DeckCreateResponseType } from "@app/types/deck";
import { PokemonSpriteType, DeckPokemonSpriteType } from "@app/types/pokemon_sprite";
import { forgetInUseDeckList } from "@app/utils/deckListShape";
import { forgetDeckOptions } from "@app/utils/deckOptionsClient";
import { triggerNotificationsRefresh } from "@app/utils/notificationEvents";
import { refreshPrefetchedPages } from "@app/utils/routerCacheClient";
import { MAX_DECK_NAME_LENGTH, countTextLength } from "@app/utils/textLength";
import { normalizeDeckCode } from "@app/utils/deckCode";
import { ACTIVITY_DECK_FORM, sendDailyActivity } from "@app/utils/dailyActivity";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";

const DECK_CODE_LENGTH = 20;
const DECK_CODE_CHECK_DEBOUNCE_MS = 500;

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
};

// 施策A-2 クイックスタート: デッキコードとデッキ名を入力してデッキを作成し、
// そのまま「デッキ選択済み」の簡素化フォーム(/records/quick)へ遷移する。
// 既存の CreateDeckModal と違い、デッキコード・デッキ名を両方とも必須にし、
// 作成後に一覧へ戻らず記録作成へ直行する点がクイックスタートの肝。
export default function DeckCodeQuickStartModal({ isOpen, onOpenChange }: Props) {
  const router = useRouter();

  const [deckName, setDeckName] = useState("");
  const [deckCode, setDeckCode] = useState("");
  // 外部API(deckIDCheck.php)で確認した結果。どのコードの結果かも持ち、入力中のコードと
  // 一致するときだけ使う(確認中は前回同様、有効扱いのまま待つ)
  const [deckCodeCheck, setDeckCodeCheck] = useState<{ code: string; valid: boolean } | null>(
    null,
  );
  const [isDisabled, setIsDisabled] = useState(false);
  // デッキ画像の読み込み状態。デッキコードが変わったら読み込み前に戻す
  // (effect で戻すと前の画像の状態での描画が一度挟まるので、前回のコードを控えて描画中に戻す)
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageDeckCode, setImageDeckCode] = useState(deckCode);
  if (imageDeckCode !== deckCode) {
    setImageDeckCode(deckCode);
    setImageLoaded(false);
  }

  // デッキアイコン(スプライト)。任意・最大2枠。
  const [sprite1, setSprite1] = useState<PokemonSpriteType | null>(null);
  const [sprite2, setSprite2] = useState<PokemonSpriteType | null>(null);
  const [activeSpriteSlot, setActiveSpriteSlot] = useState<1 | 2>(1);
  const {
    isOpen: isSpriteOpen,
    onOpen: onSpriteOpen,
    onOpenChange: onSpriteOpenChange,
  } = useDisclosure();

  // デッキコードは20桁固定。桁数が違えば即無効、20桁なら外部APIで有効性を確認する。
  // デッキ登録(CreateDeckModal)と同じ判定条件:
  // 未入力は有効(true)扱い、20桁でなければ無効、20桁なら外部APIの確認結果に従う。
  // (デッキコード必須の担保は canSubmit の桁数チェック側で行う)
  const isValidatedDeckCode = !deckCode
    ? true
    : deckCode.length !== DECK_CODE_LENGTH
      ? false
      : deckCodeCheck?.code === deckCode
        ? deckCodeCheck.valid
        : true;

  // 初回記録ファネルの副導線(A-2)にどこまで進んだかを日次で残す。
  // 「CTAは押したがデッキ登録で止まった」と「記録フォームまで行って保存しなかった」を
  // 分けるために必要(engagement-weekly-2026-09-14.md §5.6)。
  useEffect(() => {
    if (!isOpen) return;

    void sendDailyActivity([ACTIVITY_DECK_FORM]);
  }, [isOpen]);

  useEffect(() => {
    if (!deckCode || deckCode.length !== DECK_CODE_LENGTH) return;

    let cancelled = false;

    const checkDeckCode = async () => {
      try {
        const formData = new FormData();
        formData.append("deckID", deckCode);

        const res = await fetch("https://www.pokemon-card.com/deck/deckIDCheck.php", {
          method: "POST",
          body: formData,
        });

        const data = await res.json();
        if (!cancelled) {
          setDeckCodeCheck({ code: deckCode, valid: data.result === 1 });
        }
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          setDeckCodeCheck({ code: deckCode, valid: false });
        }
      }
    };

    const timerId = setTimeout(checkDeckCode, DECK_CODE_CHECK_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [deckCode]);

  const deckNameLength = countTextLength(deckName.trim());
  // 上限を超えたままではAPIが400を返すため、送信させない
  const isDeckNameTooLong = deckNameLength > MAX_DECK_NAME_LENGTH;

  // デッキコード(20桁・有効)とデッキ名の両方が揃って初めて「始める」を押せる
  const canSubmit =
    deckName.trim() !== "" &&
    !isDeckNameTooLong &&
    deckCode.length === DECK_CODE_LENGTH &&
    isValidatedDeckCode &&
    !isDisabled;

  const resetState = () => {
    setDeckName("");
    setDeckCode("");
    setDeckCodeCheck(null);
    setIsDisabled(false);
    setImageLoaded(false);
    setSprite1(null);
    setSprite2(null);
  };

  const startWithDeckCode = async () => {
    if (!canSubmit) return;

    setIsDisabled(true);

    const toastId = addToast({
      title: "デッキを登録中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    try {
      // position(1/2)を必ず付与してスロットを固定する(空スロットは詰めない)
      const pokemon_sprites: DeckPokemonSpriteType[] = [];
      if (sprite1) pokemon_sprites.push({ id: sprite1.id, position: 1 });
      if (sprite2) pokemon_sprites.push({ id: sprite2.id, position: 2 });

      const deck: DeckCreateRequestType = {
        name: deckName.trim(),
        private_flg: true,
        deck_code: deckCode,
        private_deck_code_flg: true,
        pokemon_sprites,
        tag_ids: [],
      };

      const res = await fetch("/api/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deck),
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      const created: DeckCreateResponseType = await res.json();

      if (toastId) closeToast(toastId);

      sendGAEvent("event", "cta_quickstart_deck_created", {});
      // 導線を問わないデッキ登録のベースライン計測(CreateDeckModal 側と対になる)。
      // cta_quickstart_deck_created は施策A-2の効果測定用として別に残している。
      sendGAEvent("event", "deck_created", { entry_point: "quickstart" });
      triggerNotificationsRefresh();
      forgetInUseDeckList();
      // このあと開く記録の作成の選択肢に、登録する前の一覧を残さない
      forgetDeckOptions();
      // 先読みしたホームには登録する前の描画(相棒デッキ・初デッキのバッジが無い)が残っているので捨てる。
      // 続けて記録まで保存すればそこでも捨てられるが、記録せずにホームへ戻る人もいる
      refreshPrefetchedPages();

      // 作成したデッキを選択済みにして、そのまま簡素化フォームへ直行する。
      const params = new URLSearchParams({
        deck_id: created.id,
        deck_code_id: created.latest_deck_code?.id ?? "",
        deck_name: created.name,
      });
      router.push(`/records/quick?${params.toString()}`);
    } catch (error) {
      console.error(error);
      const errorMessage =
        errorMessageOf(error);

      if (toastId) closeToast(toastId);
      addToast({
        title: "デッキ登録に失敗",
        description: (
          <>
            デッキの登録に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      setIsDisabled(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        size="sm"
        placement="center"
        scrollBehavior="inside"
        isDismissable={false}
        isKeyboardDismissDisabled={isDisabled}
        hideCloseButton={isDisabled}
        onOpenChange={() => {
          if (isDisabled) return;
          onOpenChange();
        }}
        onClose={resetState}
        classNames={{
          base: "sm:max-w-full max-h-[calc(100%-3rem)]",
        }}
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="text-lg px-3">デッキ登録から始める</ModalHeader>
              <ModalBody className="px-3 py-1 gap-3">
                {/* デッキアイコン(スプライト)。タップで PokemonSpriteModal を開いて選択する。 */}
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-default-500">
                    デッキアイコン（任意・最大2つ）
                  </span>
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
                </div>

                <Input
                  isRequired
                  isDisabled={isDisabled}
                  type="text"
                  label="デッキ名"
                  labelPlacement="outside"
                  placeholder="デッキ名を入力"
                  value={deckName}
                  onChange={(e) => setDeckName(e.target.value)}
                  isInvalid={isDeckNameTooLong}
                  errorMessage={`デッキ名は${MAX_DECK_NAME_LENGTH}文字以内で入力してください（現在${deckNameLength}文字）`}
                  description={`${deckNameLength}/${MAX_DECK_NAME_LENGTH}文字`}
                />

                <Input
                  isRequired
                  isDisabled={isDisabled}
                  isInvalid={deckCode !== "" && !isValidatedDeckCode}
                  errorMessage="有効なデッキコード(20桁)を入力してください"
                  type="text"
                  // 英数字のコード。先頭の大文字化・自動修正を止める(iOS は勝手に書き換える)
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  autoComplete="off"
                  label="デッキコード"
                  labelPlacement="outside"
                  placeholder="デッキコードを貼り付け"
                  value={deckCode}
                  // 貼り付け時に紛れ込む空白・改行・全角文字を吸収する(そのままだと桁数チェックで弾かれる)
                  onChange={(e) => setDeckCode(normalizeDeckCode(e.target.value))}
                />

                {deckCode ? (
                  <div className="relative w-full aspect-2/1">
                    {!imageLoaded && <PulseSkeleton className="absolute inset-0 rounded-lg" />}
                    <Image
                      radius="sm"
                      shadow="none"
                      alt={deckCode}
                      src={
                        isValidatedDeckCode
                          ? `https://www.pokemon-card.com/deck/deckView.php/deckID/${deckCode}.png`
                          : "https://www.pokemon-card.com/deck/deckView.php/deckID/"
                      }
                      onLoad={() => setImageLoaded(true)}
                      onError={() => {}}
                    />
                  </div>
                ) : (
                  <div className="w-full flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 px-4 py-6">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <LuLayers className="text-xl text-primary" />
                    </div>
                    <div className="font-bold text-tiny text-primary">
                      公式サイトの20桁のデッキコードを貼り付け
                    </div>
                    <div className="text-tiny text-default-400 text-center">
                      貼り付けると、ここにデッキ画像が表示されます。
                    </div>
                  </div>
                )}

                <div className="-translate-y-1">
                  <Link
                    isExternal
                    showAnchorIcon
                    underline="always"
                    href="https://www.pokemon-card.com/deck/"
                    className="text-xs"
                  >
                    <span>トレーナーズウェブサイトでデッキを構築する</span>
                  </Link>
                </div>
              </ModalBody>
              <ModalFooter>
                <Button
                  color="default"
                  variant="solid"
                  isDisabled={isDisabled}
                  onPress={onClose}
                  className="font-bold"
                >
                  閉じる
                </Button>
                <Button
                  color="primary"
                  variant="solid"
                  isDisabled={!canSubmit}
                  isLoading={isDisabled}
                  onPress={startWithDeckCode}
                  className="font-bold"
                >
                  始める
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

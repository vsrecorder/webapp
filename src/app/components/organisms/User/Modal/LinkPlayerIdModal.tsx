"use client";

import { useState } from "react";
import {
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  addToast,
  closeToast,
} from "@heroui/react";
import { LuTriangleAlert } from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import { UserPlayerCreateRequestType, UserPlayerType } from "@app/types/user_player";
import { scrollIntoViewAfterKeyboard } from "@app/utils/keyboard";
import { errorMessageOf } from "@app/utils/httpError";
import { TALL_CENTER_MODAL_CLASS_NAMES } from "@app/utils/modal";
import {
  PLAYER_ID_LENGTH,
  isValidPlayerId,
  normalizePlayerId,
  playerIdInputError,
} from "@app/utils/playerId";

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  onLinked: (userPlayer: UserPlayerType) => void;
};

export default function LinkPlayerIdModal({ isOpen, onOpenChange, onLinked }: Props) {
  const [playerId, setPlayerId] = useState("");
  const [isDisabled, setIsDisabled] = useState(false);

  // 開くたびに入力を空に戻す。effect で戻すと前回の入力での描画が一度挟まるので、
  // 前回の開閉を控えておき描画中に戻す
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setPlayerId("");
      setIsDisabled(false);
    }
  }

  // 入力は打たれたまま持ち、登録に使う値はここで寄せる(全角数字・区切りの空白やハイフンを吸収する)。
  // 打っている最中の値を書き換えると、日本語入力の変換中の文字が崩れることがある
  const normalizedPlayerId = normalizePlayerId(playerId);
  const inputError = playerIdInputError(playerId);
  const canRegister = isValidPlayerId(normalizedPlayerId);

  const handleRegister = async (onClose: () => void) => {
    // 形の合わないIDは送らない。連携は一度すると1ヶ月変えられない
    if (!canRegister) return;
    const trimmed = normalizedPlayerId;

    setIsDisabled(true);

    const toastId = addToast({
      title: "プレイヤーIDを登録中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    try {
      const body: UserPlayerCreateRequestType = { player_id: trimmed };

      const res = await fetch("/api/usersplayers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const resBody = await res.json().catch(() => ({}));

      if (!res.ok) {
        const baseMessage =
          typeof resBody?.message === "string"
            ? resBody.message
            : `連携に失敗しました: ${res.status}`;

        if (res.status === 429) {
          throw new Error(
            "試行回数の上限に達しました。しばらく時間をおいてから再度お試しください。",
          );
        }

        // 400は形(半角数字10桁)が合わない場合。画面でも確かめているので、古い版の画面のときに届く
        if (res.status === 400) {
          throw new Error("プレイヤーIDは半角数字10桁で入力してください。");
        }

        // 503は連携機能が一時停止されている場合
        if (res.status === 503) {
          throw new Error(
            "現在プレイヤーズクラブとの連携をご利用いただけません。時間をおいてから再度お試しください。",
          );
        }

        throw new Error(baseMessage);
      }

      if (toastId) closeToast(toastId);

      addToast({
        title: "プレイヤーIDを連携しました",
        color: "success",
        timeout: 3000,
      });

      onLinked(resBody as UserPlayerType);
      onClose();
    } catch (error) {
      if (toastId) closeToast(toastId);
      addToast({
        title: "連携に失敗しました",
        description: errorMessageOf(error, "不明なエラー"),
        color: "danger",
        timeout: 8000,
      });
    } finally {
      setIsDisabled(false);
    }
  };

  return (
    <Modal
      size="sm"
      placement="center"
      isOpen={isOpen}
      isDismissable={!isDisabled}
      // 処理中(isDisabled)はESC・閉じるボタン・onOpenChange経由のクローズを無効化する
      isKeyboardDismissDisabled={isDisabled}
      hideCloseButton={isDisabled}
      onOpenChange={() => {
        if (isDisabled) return;
        onOpenChange();
      }}
      // 横向きのスマホや、キーボードが出て見える範囲が狭いときに、見出しと閉じるボタンが画面の外へ出ないようにする
      classNames={TALL_CENTER_MODAL_CLASS_NAMES}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1 px-3">
              プレイヤーIDを連携
            </ModalHeader>

            <ModalBody className="px-3 py-1 flex flex-col gap-3">
              <Input
                isRequired
                isDisabled={isDisabled}
                type="text"
                // 数字のキーボードを出す(プレイヤーIDは半角数字10桁)
                inputMode="numeric"
                autoComplete="off"
                label="プレイヤーズクラブに表示されているプレイヤーID"
                labelPlacement="outside"
                placeholder="半角数字10桁"
                // 区切りの空白・ハイフン付きで貼られても切れないよう、桁数より長く受ける
                maxLength={20}
                value={playerId}
                onValueChange={setPlayerId}
                isInvalid={inputError != null}
                errorMessage={inputError}
                // 別のID(マイページでコピーできるバトレコのユーザID)を貼る取り違えがあったので、先に断っておく
                description={`半角数字${PLAYER_ID_LENGTH}桁です(いま${normalizedPlayerId.length}桁)。バトレコのユーザIDとは別のものです`}
                onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
                className="w-full"
                // 補足は2行、桁が多すぎるときの案内は1行。行数が変わってもモーダルの高さが動かないよう2行分を取る
                classNames={{ helperWrapper: "min-h-10" }}
              />

              <div className="flex items-center justify-center gap-5 text-xs text-warning-600 bg-warning-50 rounded-xl p-3">
                <LuTriangleAlert className="w-5 h-5 shrink-0" />
                <span>
                  入力されたプレイヤーIDが
                  <br />
                  <span className="font-bold">正しいかどうかの確認は行いません</span>。
                  <br />
                  <br />
                  一度連携すると、
                  <span className="font-bold">1ヶ月間は変更できません</span>。
                  <br />
                  プレイヤーIDに間違いがないか確認してから
                  <br />
                  登録してください。
                </span>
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
                キャンセル
              </Button>
              <Button
                color="primary"
                variant="solid"
                isDisabled={isDisabled || !canRegister}
                onPress={() => handleRegister(onClose)}
                className="font-bold"
              >
                連携
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

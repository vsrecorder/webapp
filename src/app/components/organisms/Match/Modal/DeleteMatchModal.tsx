import { useState, SetStateAction, Dispatch } from "react";

import { ModalContent, ModalHeader, ModalBody, ModalFooter } from "@heroui/react";
import { Alert } from "@heroui/react";
import { Checkbox } from "@heroui/react";
import { Button } from "@heroui/react";

import { addToast, closeToast } from "@heroui/react";

import { Modal } from "@app/components/atoms/AppModal";
import { MatchGetResponseType } from "@app/types/match";
import { refreshKizuna } from "@app/utils/kizunaClient";
import { refreshRecordingNow } from "@app/utils/recordingNowClient";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";
import { removeMatchEditDraft } from "@app/utils/matchDraft";

type Props = {
  match: MatchGetResponseType | null;
  setMatches: Dispatch<SetStateAction<MatchGetResponseType[] | null>>;
  isOpen: boolean;
  onOpenChange: () => void;
  onCloseForCallBackModal: () => void;
};

export default function DeleteMatchModal({
  match,
  setMatches,
  isOpen,
  onOpenChange,
  onCloseForCallBackModal,
}: Props) {
  const [isSelected, setIsSelected] = useState<boolean>(false);
  const [isDisabled, setIsDisabled] = useState<boolean>(false);

  const deleteMatch = async (onClose: () => void) => {
    setIsDisabled(true);

    const toastId = addToast({
      title: "対戦結果を削除中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    try {
      const res = await fetch(`/api/matches/${match?.id}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(await httpErrorMessage(res));
      }

      // 消した対戦の、書きかけの編集を端末に残さない
      if (match) removeMatchEditDraft(match.id);

      if (toastId) {
        closeToast(toastId);
      }

      addToast({
        title: "対戦結果の削除が完了",
        description: "対戦結果を削除しました",
        color: "success",
        timeout: 3000,
      });

      setMatches((prev) => {
        if (!prev) return prev;
        return prev.filter((m) => m.id !== match?.id);
      });

      // 使用デッキのきずなLv.が動く(対戦の数・勝敗・メモ)
      refreshKizuna();
      // 画面下の「続きを記録」バーとホームの記録中カードの勝敗を合わせる
      refreshRecordingNow();

      onClose();
      setIsSelected(false);
      setIsDisabled(false);
      onCloseForCallBackModal();
    } catch (error) {
      console.error(error);

      const errorMessage =
        errorMessageOf(error);

      if (toastId) {
        closeToast(toastId);
      }

      addToast({
        title: "対戦結果の削除に失敗",
        description: (
          <>
            対戦結果の削除に失敗しました
            <br />
            {errorMessage}
          </>
        ),
        color: "danger",
        timeout: 5000,
      });

      onClose();
      setIsSelected(false);
      setIsDisabled(false);
      onCloseForCallBackModal();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      size={"sm"}
      placement="center"
      hideCloseButton
      onOpenChange={onOpenChange}
      isDismissable={!isDisabled}
      // 処理中はESCキーでも閉じられないようにする
      isKeyboardDismissDisabled={isDisabled}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="px-3 flex items-center gap-2">
              この対戦結果を削除しますか？
            </ModalHeader>
            <ModalBody className="px-2 py-1">
              <Alert color="danger">
                <Checkbox
                  name="delete-match-confirm"
                  size={"sm"}
                  color="danger"
                  isDisabled={isDisabled}
                  isSelected={isSelected}
                  defaultSelected={false}
                  onValueChange={setIsSelected}
                >
                  削除する
                </Checkbox>
              </Alert>
            </ModalBody>
            <ModalFooter>
              <Button
                color="default"
                variant="solid"
                isDisabled={isDisabled}
                onPress={() => {
                  onClose();
                  setIsSelected(false);
                  setIsDisabled(false);
                }}
                className="font-bold"
              >
                戻る
              </Button>
              <Button
                color="danger"
                variant="solid"
                isDisabled={isDisabled || !isSelected}
                onPress={() => {
                  deleteMatch(onClose);
                }}
                className="text-white font-bold"
              >
                削除
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

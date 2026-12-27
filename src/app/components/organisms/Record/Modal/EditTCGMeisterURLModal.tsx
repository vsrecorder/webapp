import { SetStateAction, Dispatch } from "react";
import { useState } from "react";

import { addToast, closeToast } from "@heroui/react";
import { Button } from "@heroui/react";
import { Input } from "@heroui/react";
import { Link as HeroLink } from "@heroui/react";

import { ModalContent, ModalHeader, ModalBody, ModalFooter } from "@heroui/react";

import {
  RecordGetByIdResponseType,
  RecordUpdateRequestType,
  RecordUpdateResponseType,
} from "@app/types/record";

import { Modal } from "@app/components/atoms/AppModal";
import { safeExternalUrl } from "@app/utils/url";
import { scrollIntoViewAfterKeyboard } from "@app/utils/keyboard";
import { httpErrorMessage, errorMessageOf } from "@app/utils/httpError";

type Props = {
  record: RecordGetByIdResponseType;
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
  const [tcgMeisterURL, setTCGMeisterURL] = useState<string>(
    record.tcg_meister_url ?? "",
  );
  const [isDisabled, setIsDisabled] = useState(false);

  // 入力された値がTCGマイスターのURLか
  const isTCGMeisterURL =
    tcgMeisterURL.substring(0, 23) == "https://tcg.sfc-jpn.jp/" ||
    tcgMeisterURL.substring(0, 22) == "http://tcg.sfc-jpn.jp/";
  // 空でなくTCGマイスター以外のURLなら無効
  const isInvalidTCGMeisterURL = tcgMeisterURL != "" && !isTCGMeisterURL;
  // 有効な入力で、かつ記録のURLから変更があれば保存できる(空に戻すのも変更)
  const couldChangeTCGMeisterURL =
    !isInvalidTCGMeisterURL && tcgMeisterURL != record.tcg_meister_url;

  /*
   *
   * 記録を更新する関数
   *
   */
  async function updateRecord(onClose: () => void) {
    setIsDisabled(true);

    const toastId = addToast({
      title: "変更中",
      description: "しばらくお待ちください",
      color: "default",
      promise: new Promise(() => {}),
    });

    const data: RecordUpdateRequestType = {
      official_event_id: record.official_event_id,
      tonamel_event_id: record.tonamel_event_id,
      friend_id: record.friend_id,
      deck_id: record.deck_id,
      deck_code_id: record.deck_code_id,
      private_flg: record.private_flg,
      ignore_stats_flg: record.ignore_stats_flg,
      regulation_id: record.regulation_id,
      tcg_meister_url: tcgMeisterURL,
      memo: record.memo,
      event_date: record.event_date,
      unofficial_event_id: record.unofficial_event_id,
      // tag_ids は送った集合に置き換わるため、変更しない場合も現在の付与を送り直す。
      tag_ids: (record.tags ?? []).map((tag) => tag.id),
    };

    try {
      const res = await fetch(`/api/records/${record.id}`, {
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
          tcg_meister_url: ret.tcg_meister_url,
        };
      });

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

  return (
    <Modal
      isOpen={isOpen}
      size={"sm"}
      placement="center"
      hideCloseButton
      onOpenChange={onOpenChange}
      onClose={() => {
        setIsDisabled(false);
      }}
      isDismissable={!isDisabled}
      // 処理中はESCキーでも閉じられないようにする
      isKeyboardDismissDisabled={isDisabled}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader>TCGマイスターのURLを編集</ModalHeader>
            <ModalBody>
              <Input
                isDisabled={isDisabled}
                isInvalid={isInvalidTCGMeisterURL}
                errorMessage="TCGマイスターのリンクを入力してください"
                size="md"
                radius="md"
                type="text"
                // URL 用のキーボード(「/」「.」が打ちやすい)を出し、大文字化・自動修正を止める
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
                label=""
                labelPlacement="outside"
                placeholder="https://tcg.sfc-jpn.jp/tour.asp?tid=XXXXXX"
                value={tcgMeisterURL}
                onChange={(e) => setTCGMeisterURL(e.target.value)}
                onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
              />

              {!record.tcg_meister_url ? (
                <></>
              ) : safeExternalUrl(record.tcg_meister_url) ? (
                <HeroLink
                  isExternal
                  showAnchorIcon
                  underline="always"
                  href={safeExternalUrl(record.tcg_meister_url)}
                  className="text-tiny"
                >
                  {record.tcg_meister_url}
                </HeroLink>
              ) : (
                // http/https以外が保存されている場合はリンクにしない。
                // 何が入っているかは見せて、本人が直せるようにする。
                <span className="text-tiny text-default-500">
                  {record.tcg_meister_url}
                </span>
              )}
            </ModalBody>
            <ModalFooter>
              <Button
                color="default"
                variant="solid"
                isDisabled={isDisabled}
                onPress={onClose}
                className="font-bold"
              >
                戻る
              </Button>
              <Button
                color="success"
                variant="solid"
                isDisabled={isDisabled || !couldChangeTCGMeisterURL}
                onPress={() => {
                  updateRecord(onClose);
                }}
                className="font-bold"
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

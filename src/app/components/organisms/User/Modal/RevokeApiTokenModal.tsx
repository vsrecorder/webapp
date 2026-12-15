"use client";

import { useState } from "react";
import { ModalContent, ModalHeader, ModalBody, ModalFooter, Button, addToast } from "@heroui/react";
import { sendGAEvent } from "@next/third-parties/google";

import { Modal } from "@app/components/atoms/AppModal";
import { ApiTokenType } from "@app/types/api_token";
import { API_TOKEN_REQUEST_TIMEOUT_MS } from "@app/utils/apiToken";
import { errorMessageOf, httpErrorMessage } from "@app/utils/httpError";
import { timeoutSignal } from "@app/utils/timeoutSignal";

type Props = {
  // 無効にするキー。null のあいだは閉じている
  token: ApiTokenType | null;
  onClose: () => void;
  onRevoked: (id: string) => void;
  // 無効にできなかったとき(一覧を取り直してもらう。時間切れでも、実は届いていることがある)
  onFailed?: () => void;
};

/*
 * アクセスキーを無効にする前の確認。
 *
 * 無効にすると元に戻せず、そのキーを使っている AI エージェントはすぐに読めなくなる。
 * 期限切れのキーはもう使えないので、同じ操作を「一覧から消す」として出す。
 */
export default function RevokeApiTokenModal({ token, onClose, onRevoked, onFailed }: Props) {
  const [busy, setBusy] = useState(false);

  // 閉じるアニメーションの間も中身を出し続けるため、最後に開いたキーを覚えておく
  // (token が null になった瞬間に名前が消えると、閉じ際に文が崩れて見える)
  const [shown, setShown] = useState(token);
  if (token !== null && token !== shown) setShown(token);

  const handleRevoke = async () => {
    if (!shown || busy) return;
    setBusy(true);

    try {
      const res = await fetch(`/api/api_tokens/${encodeURIComponent(shown.id)}`, {
        method: "DELETE",
        signal: timeoutSignal(API_TOKEN_REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(await httpErrorMessage(res));

      addToast({
        title: shown.expired ? "アクセスキーを一覧から消しました" : "アクセスキーを無効にしました",
        color: "success",
        timeout: 3000,
      });
      onRevoked(shown.id);
      onClose();
      // 計測は最後に送る(ここで例外が出ても、無効にできたことは画面に反映し終えている)
      sendGAEvent("event", "api_token_revoke", { expired: shown.expired });
    } catch (error) {
      addToast({
        title: shown.expired ? "消せませんでした" : "無効にできませんでした",
        description: errorMessageOf(error, "不明なエラー"),
        color: "danger",
        timeout: 8000,
      });
      onFailed?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      size="sm"
      placement="center"
      isOpen={token !== null}
      isDismissable={!busy}
      isKeyboardDismissDisabled={busy}
      hideCloseButton={busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1 px-3">
          {shown?.expired ? "アクセスキーを一覧から消す" : "アクセスキーを無効にする"}
        </ModalHeader>

        <ModalBody className="flex flex-col gap-3 px-3 py-1 text-sm">
          <p>
            <span className="font-bold break-all">「{shown?.name}」</span>
            {shown?.expired ? "を一覧から消しますか？" : "を無効にしますか？"}
          </p>
          {!shown?.expired && (
            <p className="text-xs leading-relaxed text-default-500">
              このキーを使っている AI エージェントは、すぐにバトレコのデータを読めなくなります。無効にしたキーは元に戻せません。
            </p>
          )}
        </ModalBody>

        <ModalFooter>
          <Button
            color="default"
            variant="solid"
            isDisabled={busy}
            onPress={onClose}
            className="font-bold"
          >
            キャンセル
          </Button>
          <Button
            color="danger"
            variant="solid"
            isLoading={busy}
            onPress={handleRevoke}
            className="font-bold"
          >
            {shown?.expired ? "消す" : "無効にする"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

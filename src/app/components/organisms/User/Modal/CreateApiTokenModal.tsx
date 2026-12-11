"use client";

import { useEffect, useState } from "react";
import {
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  addToast,
} from "@heroui/react";
import { LuTriangleAlert } from "react-icons/lu";
import { sendGAEvent } from "@next/third-parties/google";

import { Modal } from "@app/components/atoms/AppModal";
import SegmentedButtons from "@app/components/molecules/SegmentedButtons";
import ApiTokenConnectGuide, { CopyRow } from "@app/components/organisms/User/ApiTokenConnectGuide";
import { ApiTokenCreateResponseType, ApiTokenType } from "@app/types/api_token";
import {
  API_TOKEN_DEFAULT_LIFETIME_DAYS,
  API_TOKEN_LIFETIMES,
  API_TOKEN_NAME_MAX_LENGTH,
  API_TOKEN_REQUEST_TIMEOUT_MS,
  ApiTokenLifetimeDays,
  apiTokenCreateErrorMessage,
  isValidApiTokenName,
} from "@app/utils/apiToken";
import { errorMessageOf, httpErrorMessage } from "@app/utils/httpError";
import { scrollIntoViewAfterKeyboard } from "@app/utils/keyboard";
import { UPSTREAM_UNAVAILABLE_HEADER } from "@app/utils/upstreamOutage";

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  // 使えるキーの上限(失敗したときの文に使う)
  limit: number;
  mcpUrl: string;
  // 発行できたキー(キーそのものは含めない)。一覧へ足すために渡す
  onCreated: (token: ApiTokenType) => void;
  // 発行できなかったとき(一覧を取り直してもらう)
  onFailed?: () => void;
};

const LIFETIME_OPTIONS = API_TOKEN_LIFETIMES.map((lifetime) => ({
  key: String(lifetime.days),
  label: lifetime.label,
}));

/*
 * アクセスキーの発行。入力(名前と期限)→ 発行できたキーの表示、の2段。
 *
 * キーそのものが見られるのは、発行直後のこの画面だけ(サーバにはハッシュしか残らない)。
 * 控える前に閉じてしまうと発行し直すしかないので、表示の段では外側タップ・ESC・×では
 * 閉じず、下のボタンでだけ閉じる。キーはこの部品の state にだけ持ち、一覧のデータや
 * localStorage には入れない。閉じたら、閉じるアニメーションが終わるのを待って捨てる。
 */

// 閉じてからキーを捨てるまでの待ち。閉じるアニメーション(AppModal の退場 0.18 秒)より長くとる
// (すぐ捨てると、閉じている最中に中身が入力の画面へ切り替わって見える)
const DISCARD_AFTER_CLOSE_MS = 400;
export default function CreateApiTokenModal({
  isOpen,
  onOpenChange,
  limit,
  mcpUrl,
  onCreated,
  onFailed,
}: Props) {
  const [name, setName] = useState("");
  const [days, setDays] = useState<ApiTokenLifetimeDays>(API_TOKEN_DEFAULT_LIFETIME_DAYS);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<ApiTokenCreateResponseType | null>(null);

  // 開くたびに入力へ戻す(前回のキーもここで捨てる)。effect で戻すと前回の内容での描画が
  // 一度挟まるので、前回の開閉を控えておき描画中に戻す
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setName("");
      setDays(API_TOKEN_DEFAULT_LIFETIME_DAYS);
      setBusy(false);
      setCreated(null);
    }
  }

  // 閉じたらキーを捨てる(開き直すまで state に残さない)
  useEffect(() => {
    if (isOpen) return;

    const timer = setTimeout(() => setCreated(null), DISCARD_AFTER_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const canSubmit = isValidApiTokenName(name) && !busy;

  const handleCreate = async () => {
    if (!canSubmit) return;
    setBusy(true);

    try {
      const res = await fetch("/api/api_tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), expires_in_days: days }),
        signal: AbortSignal.timeout(API_TOKEN_REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        const unavailable = res.headers.get(UPSTREAM_UNAVAILABLE_HEADER) === "1";
        throw new Error(
          apiTokenCreateErrorMessage(res.status, { limit, unavailable }) ??
            (await httpErrorMessage(res)),
        );
      }

      const body = (await res.json()) as ApiTokenCreateResponseType;
      if (typeof body?.token !== "string" || body.token === "") {
        throw new Error("発行の結果を読み取れませんでした");
      }

      sendGAEvent("event", "api_token_create", { expires_in_days: days });
      setCreated(body);
      // 一覧へはキーそのものを渡さない
      onCreated({
        id: body.id,
        name: body.name,
        token_hint: body.token_hint,
        created_at: body.created_at,
        expires_at: body.expires_at,
        expired: body.expired,
        last_used_at: body.last_used_at,
      });
    } catch (error) {
      addToast({
        title: "発行できませんでした",
        description: errorMessageOf(error, "不明なエラー"),
        color: "danger",
        timeout: 8000,
      });
      // 発行は通ったのに応答だけ届かなかった場合(時間切れを含む)も、取り直せば一覧に出る
      // (キーは見られないので、利用者はそれを無効にして発行し直す)
      onFailed?.();
    } finally {
      setBusy(false);
    }
  };

  // 表示の段と処理中は、外側タップ・ESC・×で閉じない
  const locked = busy || created !== null;

  return (
    <Modal
      size="sm"
      placement="center"
      scrollBehavior="inside"
      isOpen={isOpen}
      isDismissable={!locked}
      isKeyboardDismissDisabled={locked}
      hideCloseButton={locked}
      onOpenChange={() => {
        if (locked) return;
        onOpenChange();
      }}
      classNames={{
        // scrollBehavior="inside" 既定の max-h(100%-8rem) だと、幅 320px の画面で注意書きの
        // 末尾(信頼できる相手にだけ渡す旨)がスクロールの下に隠れるため、余白を 3rem まで縮める
        base: "max-h-[calc(100%-3rem)]",
      }}
    >
      <ModalContent>
        {(onClose) =>
          created ? (
            <>
              <ModalHeader className="flex flex-col gap-1 px-3">
                アクセスキーを発行しました
              </ModalHeader>

              <ModalBody className="flex flex-col gap-3 px-3 py-1">
                <CopyRow
                  label="アクセスキー"
                  value={created.token}
                  copiedTitle="アクセスキーをコピーしました"
                />

                <div className="flex items-start gap-2 rounded-xl bg-warning-50 p-3 text-xs leading-relaxed text-warning-600">
                  <LuTriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <span className="font-bold">
                      このキーが表示されるのは今だけです。
                    </span>
                    閉じると二度と表示できません。コピーして AI エージェントに登録してから閉じてください。
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-default-600">つなぎ方</span>
                  <ApiTokenConnectGuide mcpUrl={mcpUrl} />
                </div>
              </ModalBody>

              <ModalFooter>
                {/* ここだけは Modal の onOpenChange(表示の段では閉じさせない)を通さず、親へ直接伝える */}
                <Button
                  color="primary"
                  variant="solid"
                  onPress={() => onOpenChange()}
                  className="font-bold"
                >
                  キーを控えたので閉じる
                </Button>
              </ModalFooter>
            </>
          ) : (
            <>
              <ModalHeader className="flex flex-col gap-1 px-3">アクセスキーを発行</ModalHeader>

              <ModalBody className="flex flex-col gap-4 px-3 py-1">
                <Input
                  isRequired
                  isDisabled={busy}
                  type="text"
                  label="名前（どの AI に渡すキーか）"
                  labelPlacement="outside"
                  placeholder="例: Muse"
                  maxLength={API_TOKEN_NAME_MAX_LENGTH}
                  value={name}
                  onValueChange={setName}
                  onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
                  className="w-full"
                />

                <div className="flex flex-col gap-1.5">
                  <span className="text-sm">有効期限</span>
                  <SegmentedButtons
                    role="radiogroup"
                    ariaLabel="有効期限"
                    options={LIFETIME_OPTIONS}
                    value={String(days)}
                    onChange={(key) => {
                      if (busy) return;
                      setDays(Number(key) as ApiTokenLifetimeDays);
                    }}
                  />
                  <span className="text-xs text-default-500">
                    期限が切れたキーは使えなくなります。続けて使うときは、発行し直してください。
                  </span>
                </div>

                <div className="flex items-start gap-2 rounded-xl bg-warning-50 p-3 text-xs leading-relaxed text-warning-600">
                  <LuTriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    {/* 読める範囲は、利用規約・プライバシーポリシーに並べたものと揃える
                        (MCP のツールを足して読めるものが増えたら、3か所とも直す) */}
                    このキーを渡した相手は、
                    <span className="font-bold">
                      あなたの対戦記録・デッキ・メモ・成績をすべて読めます
                    </span>
                    。ユーザ名・ユーザID・称号とランク・Myジムの店舗・プレイヤーズクラブと連携しているかも読めます。書き込みや削除はできません。信頼できる
                    AI エージェントにだけ渡してください。
                  </span>
                </div>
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
                  color="primary"
                  variant="solid"
                  isDisabled={!canSubmit}
                  isLoading={busy}
                  onPress={handleCreate}
                  className="font-bold"
                >
                  発行
                </Button>
              </ModalFooter>
            </>
          )
        }
      </ModalContent>
    </Modal>
  );
}

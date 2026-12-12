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
  apiTokenFullMessage,
  isApiTokenCreateBlockedStatus,
  isAppJsonResponse,
  isValidApiTokenName,
} from "@app/utils/apiToken";
import { errorMessageOf, httpErrorMessage } from "@app/utils/httpError";
import { scrollIntoViewAfterKeyboard } from "@app/utils/keyboard";
import { holdPageReload, PUSH_DEFERRED_MESSAGE_TYPE } from "@app/utils/pageReloadHold";
import { timeoutSignal } from "@app/utils/timeoutSignal";
import { UPSTREAM_UNAVAILABLE_HEADER } from "@app/utils/upstreamOutage";

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  // 使えるキーの上限(失敗したときの文に使う)
  limit: number;
  // 使えるキーが上限に達しているか(開いている間に一覧が変わって達したときに、発行を止める)
  isFull?: boolean;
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
 *
 * 表示の段で、キーを失わせないためにしていること:
 *   - 下のボタンは、コピーのボタンを押す前だと1回では閉じない(確かめてから閉じる)。
 *     クリップボードへ書けず長押しで写した人もいるので、止めはせず、もう一度押せば閉じる
 *   - ページの読み込み直し・ほかのページへの移動・タブを閉じる操作の前に、ブラウザの確認を出す
 *     (beforeunload。iOS の Safari は出さない)
 *   - アップデート中の覆いに、読み込み直しと描き直しを見送らせる(utils/pageReloadHold.ts)
 *
 * 入力の段では、もう一度押しても通らない断られ方(使えるキーが上限・発行の回数が上限)のあと、
 * 「発行」を押せなくする。上流は発行の回数を上限の判定より前で数えるので、押し直すたびに
 * 1時間あたりの回数の枠が減り、使い切るとキーを無効にしても1時間発行できなくなる。
 */

// 閉じてからキーを捨てるまでの待ち。閉じるアニメーション(AppModal の退場 0.18 秒)より長くとる
// (すぐ捨てると、閉じている最中に中身が入力の画面へ切り替わって見える)
const DISCARD_AFTER_CLOSE_MS = 400;
export default function CreateApiTokenModal({
  isOpen,
  onOpenChange,
  limit,
  isFull = false,
  mcpUrl,
  onCreated,
  onFailed,
}: Props) {
  const [name, setName] = useState("");
  const [days, setDays] = useState<ApiTokenLifetimeDays>(API_TOKEN_DEFAULT_LIFETIME_DAYS);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<ApiTokenCreateResponseType | null>(null);
  // もう一度押しても通らない断られ方をしたときの、その理由(入力の段に出し、発行を止める)
  const [rejected, setRejected] = useState<string | null>(null);
  // 表示の段: コピーのボタンを押したか、押す前に「閉じる」を押して確かめている最中か
  const [copied, setCopied] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);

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
      setRejected(null);
      setCopied(false);
      setConfirmingClose(false);
    }
  }

  // 閉じたらキーを捨てる(開き直すまで state に残さない)
  useEffect(() => {
    if (isOpen) return;

    const timer = setTimeout(() => setCreated(null), DISCARD_AFTER_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // キーを表示している間は、ページを作り直させない
  const showingKey = isOpen && created !== null;
  useEffect(() => {
    if (!showingKey) return;

    const release = holdPageReload();
    const confirmLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // 古い Chrome は、returnValue を入れないと確認を出さない
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", confirmLeave);

    // push 通知のタップは、Service Worker がこの画面を避ける(holdPageReload が知らせている)。
    // 開かずに見送ったとき(iOS のホーム画面アプリ)は、タップが効かなかったように見えるので知らせる
    const onServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type !== PUSH_DEFERRED_MESSAGE_TYPE) return;

      addToast({
        title: "通知はあとで開けます",
        description: "キーを控えて閉じたあと、右上のベルから開いてください。",
        color: "primary",
        timeout: 8000,
      });
    };
    const serviceWorker = "serviceWorker" in navigator ? navigator.serviceWorker : undefined;
    serviceWorker?.addEventListener("message", onServiceWorkerMessage);

    return () => {
      release();
      window.removeEventListener("beforeunload", confirmLeave);
      serviceWorker?.removeEventListener("message", onServiceWorkerMessage);
    };
  }, [showingKey]);

  // 開いている間に一覧が変わって上限に達したとき(ほかのタブで発行した)も、同じ理由で止める
  const blockedReason = isFull ? apiTokenFullMessage(limit) : rejected;
  const canSubmit = isValidApiTokenName(name) && !busy && blockedReason === null;

  const handleCreate = async () => {
    if (!canSubmit) return;
    setBusy(true);

    try {
      const res = await fetch("/api/api_tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), expires_in_days: days }),
        signal: timeoutSignal(API_TOKEN_REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        // 状態コードごとの文は、バトレコのサーバが自分で返した応答にだけ使う。nginx が HTML で返す
        // 503(webapp の入れ替え中)・429(流量制限。数秒で解ける)は、意味が違うので汎用の文にする
        const unavailable = res.headers.get(UPSTREAM_UNAVAILABLE_HEADER) === "1";
        const specific = isAppJsonResponse(res)
          ? apiTokenCreateErrorMessage(res.status, { limit, unavailable })
          : null;
        if (specific !== null && isApiTokenCreateBlockedStatus(res.status)) {
          setRejected(specific);
        }
        throw new Error(specific ?? (await httpErrorMessage(res)));
      }

      const body = (await res.json()) as ApiTokenCreateResponseType;
      if (typeof body?.token !== "string" || body.token === "") {
        throw new Error("発行の結果を読み取れませんでした");
      }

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
      // 計測は最後に送る(ここで例外が出ても、キーは表示し終えている)
      sendGAEvent("event", "api_token_create", { expires_in_days: days });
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

  // 表示の段の「閉じる」。コピーのボタンを押す前なら、1回目は確かめるだけにする
  const askingBeforeClose = confirmingClose && !copied;
  const handleCloseKey = () => {
    if (!copied && !confirmingClose) {
      setConfirmingClose(true);
      return;
    }
    onOpenChange();
  };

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
        // 末尾(信頼できる AI エージェントにだけ渡す旨)がスクロールの下に隠れるため、余白を 3rem まで縮める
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
                  onCopied={() => {
                    setCopied(true);
                    setConfirmingClose(false);
                  }}
                  focusOnMount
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

              <ModalFooter className="flex-col items-end gap-2">
                {askingBeforeClose && (
                  <p role="alert" className="self-stretch text-xs leading-relaxed text-danger-600">
                    コピーのボタンがまだ押されていません。閉じると、このキーは二度と表示できません。控えてあれば、もう一度押すと閉じます。
                  </p>
                )}
                {/* ここだけは Modal の onOpenChange(表示の段では閉じさせない)を通さず、親へ直接伝える */}
                <Button
                  color={askingBeforeClose ? "danger" : "primary"}
                  variant="solid"
                  onPress={handleCloseKey}
                  className="font-bold"
                >
                  {askingBeforeClose ? "それでも閉じる" : "キーを控えたので閉じる"}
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
                  // Enter で発行する(入力欄が1つのフォームで、Enter が何も起こさないのは不自然)。
                  // かな漢字変換を確定する Enter では発行しない(isComposing。Safari は確定の
                  // keydown で isComposing が false になるので、keyCode 229 も見る)。
                  // 押しっぱなしの繰り返しも数えない。押せるかどうかは handleCreate が見る
                  enterKeyHint="done"
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.repeat) return;
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    e.preventDefault();
                    handleCreate();
                  }}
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
                        (MCP のツールを足して読めるものが増えたら、3か所とも直す)。
                        称号のツールは、公式サイトの結果から数えたシティリーグの優勝・入賞・参加の数と、
                        入賞などの段階を達成したかを返す。利用者が自分で入れた情報ではないので、括弧で明記している。
                        書き出しは「だれが」を書かずにキーの側から書く。キーは持っていればだれでも使えるので、
                        「渡した相手」「渡した AI」と書くと、人に見せた・画面を撮って出回った場合が抜けて読める */}
                    このキーを使うと、
                    <span className="font-bold">
                      あなたの対戦記録・デッキ・メモ・成績をすべて読めます
                    </span>
                    。ユーザ名・ユーザID・称号とランク（判定に使うシティリーグの成績を含む）・Myジムの店舗・プレイヤーズクラブと連携しているかも読めます。書き込みや削除はできません。信頼できる
                    AI エージェントにだけ渡し、ほかの人には見せないでください。
                  </span>
                </div>
              </ModalBody>

              <ModalFooter className="flex-wrap">
                {blockedReason !== null && (
                  <p className="w-full text-xs leading-relaxed text-danger-600">{blockedReason}</p>
                )}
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

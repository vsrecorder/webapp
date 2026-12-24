"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { Button, Card, CardBody, useDisclosure } from "@heroui/react";
import { LuBot, LuChevronDown, LuInfo, LuTriangleAlert } from "react-icons/lu";

import PanelHeading from "@app/components/atoms/PanelHeading";
import FetchErrorBox from "@app/components/molecules/FetchErrorBox";
import ApiTokenConnectGuide from "@app/components/organisms/User/ApiTokenConnectGuide";
import CreateApiTokenModal from "@app/components/organisms/User/Modal/CreateApiTokenModal";
import RevokeApiTokenModal from "@app/components/organisms/User/Modal/RevokeApiTokenModal";

import { useSeededResource } from "@app/hooks/useSeededResource";
import { ApiTokenGetResponseType, ApiTokenType } from "@app/types/api_token";
import {
  API_TOKENS_SWR_KEY,
  MCP_URL_OPENED_PARAM,
  MCP_URL_OPENED_VALUE,
  usableApiTokenCount,
} from "@app/utils/apiToken";
import { formatJSTDateNumeric } from "@app/utils/date";
import { noteServerSnapshot } from "@app/utils/serverSnapshot";

async function fetchApiTokens(): Promise<ApiTokenGetResponseType> {
  const res = await fetch("/api/api_tokens", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch");

  return res.json();
}

type Props = {
  // ページ(サーバ側)で取った一覧。取れなかったときは null で、こちらで取り直す
  initial: ApiTokenGetResponseType | null;
  // その一覧をサーバが取った時刻(ミリ秒)。分からないときは渡さない(いつも取り直す)
  initialFetchedAt?: number | null;
  // 接続先(MCP エンドポイント)の URL
  mcpUrl: string;
  // 接続先の URL をブラウザで開いて送られてきたか(ページが URL の印を読んで渡す)
  openedMcpUrl?: boolean;
};

const TITLE = "AI エージェント連携";

function CardHeading() {
  return <PanelHeading icon={LuBot}>{TITLE}</PanelHeading>;
}

// 取得に失敗したときの高さの型枠(FetchErrorBox の sizer)。実カードの「見出し＋説明＋ボタン」に合わせる
function ApiTokenCardSkeleton() {
  return (
    <Card className="shadow-md">
      <CardBody className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 shrink-0 animate-pulse rounded-md bg-default-100" />
          <div className="h-2.5 w-28 animate-pulse rounded-full bg-default-100" />
        </div>
        <div className="h-8 w-full animate-pulse rounded-lg bg-default-100" />
        <div className="h-8 w-full animate-pulse rounded-lg bg-default-100" />
      </CardBody>
    </Card>
  );
}

type RowProps = {
  token: ApiTokenType;
  onRevoke: (token: ApiTokenType) => void;
};

type TokenFactProps = {
  label: string;
  // 値の文字の色など(既定は濃い灰色)
  valueClassName?: string;
  children: React.ReactNode;
};

// キーの情報の1項目。ラベルを上に小さく、値を下に置く(1行に並べると、どの日付が何か分かりにくい)
function TokenFact({ label, valueClassName = "text-default-700", children }: TokenFactProps) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[0.625rem] leading-none text-default-400">{label}</dt>
      <dd className={`truncate text-xs font-medium leading-snug ${valueClassName}`}>{children}</dd>
    </div>
  );
}

/*
 * 一覧の1本。上の段に名前と無効化のボタン、下の段に作成日・有効期限・最終利用・キーの末尾を
 * 2列で並べる。スマホの幅で日付を「・」でつなぐと折り返して、どれが何の日付か読み取れなかった
 * (2026-12-11、運営者の指摘)。
 */
function ApiTokenRow({ token, onRevoke }: RowProps) {
  return (
    <li className="flex flex-col gap-2.5 rounded-xl bg-default-100 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span
            className={`min-w-0 truncate text-sm font-bold ${
              token.expired ? "text-default-400" : "text-default-700"
            }`}
          >
            {token.name}
          </span>
          {token.expired && (
            <span className="shrink-0 rounded-full bg-danger-50 px-1.5 py-0.5 text-[0.625rem] font-bold leading-none text-danger-600">
              期限切れ
            </span>
          )}
        </div>
        {/* 見た目は「無効にする」だけ。読み上げでは、どのキーのボタンかが分かるように名前を添える */}
        <Button
          size="sm"
          variant="light"
          color="danger"
          className="-my-1 -mr-2 shrink-0 font-bold"
          aria-label={`「${token.name}」を${token.expired ? "一覧から消す" : "無効にする"}`}
          onPress={() => onRevoke(token)}
        >
          {token.expired ? "消す" : "無効にする"}
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
        <TokenFact label="作成日">{formatJSTDateNumeric(token.created_at)}</TokenFact>
        <TokenFact
          label="有効期限"
          valueClassName={token.expired ? "text-danger-600" : "text-default-700"}
        >
          {formatJSTDateNumeric(token.expires_at)}
        </TokenFact>
        <TokenFact
          label="最終利用"
          valueClassName={token.last_used_at ? "text-default-700" : "text-default-400"}
        >
          {token.last_used_at ? formatJSTDateNumeric(token.last_used_at) : "未使用"}
        </TokenFact>
        {/* 手元のキーと見比べて、どれかを見分けるためのもの */}
        <TokenFact label="キーの末尾">
          <span className="font-mono">…{token.token_hint}</span>
        </TokenFact>
      </dl>
    </li>
  );
}

/*
 * ユーザページ(/users)の「AI エージェント連携」カード。
 *
 * AI エージェント(Muse など)に預けるアクセスキーの発行・一覧・無効化と、つなぎ方を置く。
 * キーを持つ AI は、本人の対戦記録・デッキ・メモ・成績と、ユーザ名・ユーザID・称号とランク(判定に使う
 * シティリーグの成績を含む)・Myジムの店舗・プレイヤーズクラブと連携しているかを読める(読み取りだけ。
 * 発行のモーダルと規約に同じ一覧がある)。設計は core-apiserver の adr/personal-access-token-and-mcp.md。
 *
 * ■ 出すかどうかは、上流のスイッチ(enabled)に従う
 * 機能を公開するかどうかは core-apiserver の環境変数だけで切り替える(告知の前に画面だけ
 * 先に反映されても、見えないようにする)。enabled は利用者ごとの値で、公開の前に運営者だけに
 * 許している間は、運営者にだけ true が返る(core-apiserver の controller.McpAccess)。
 *
 *   有効                     → 出す
 *   無効・キーが1本でもある  → 出す(発行はできないが、確かめて無効にできるように)
 *   無効・キーが無い         → 何も出さない
 *
 * 一覧はページ(サーバ側)が取って渡すので、ふつうは最初の描画で出すかどうかが決まっている。
 * 渡されなかったとき(サーバ側で取れなかった)だけ、取れるまで何も出さない。
 *
 * ■ サーバが渡した一覧が使い回されたものなら、マウント直後に裏で取り直す
 * サーバが渡した一覧は、ページの描画結果ごと Next のルータキャッシュに残る。ブラウザの「戻る」は
 * 古さに関わらずそれを出し、リンクでの遷移も staleTimes.dynamic(15 秒)のあいだは使い回す。
 * そのまま出すと、発行したキーが一覧に無い・無効にしたキーが残っている、という表示になる
 * (本番ビルドで、発行 → 別のページ → 戻る、で発行前の一覧が出た。2026-12-11)。
 * どのキーが生きているかを見せる欄なので、古い一覧を出したままにしない
 * (記録・デッキの一覧と同じ考え方。next.config.ts の staleTimes のコメント)。
 *
 * サーバがたったいま取った一覧だと分かるときは、取り直さない(utils/serverSnapshot.ts)。
 * いつも取り直していた頃は、ページを開くたびに一覧を2回取っていた(サーバ側で1回、直後に
 * ブラウザからもう1回。欄が出ない利用者でも同じ)。見分けが付かないとき(時刻が渡されない・
 * ブラウザの時計がずれている)は、これまでどおり取り直す。
 *
 * 発行・無効化のあとも取り直す。画面の一覧はその場で書き換えるが、取り直すことで
 *   - 先に走っていた取得(マウント直後のもの)が、変更前の一覧で上書きするのを防ぐ
 *     (useSeededResource は、取り直すと前の取得の結果を捨てる)
 *   - ほかのタブ・端末での変更にも追いつく
 * あわせて router.refresh() で、ルータキャッシュに残る描画結果も新しくする(戻ったときに
 * 古い一覧が一瞬見えるのを防ぐ)。
 *
 * ■ router.refresh() は、モーダルが閉じてから呼ぶ
 * 発行できた直後(キーを表示している最中)に呼んではならない。
 *   - refresh の取得が、webapp の入れ替え直後(ビルドの食い違い)・通信の失敗・nginx の HTML
 *     (流量制限の 429 など)に当たると、Next はページ全体を読み込み直す
 *     (utils/upstreamOutageClient.ts の webappRestarted のコメント)。モーダルごと消え、
 *     キーは二度と見られない。
 *   - refresh は history.state を Next のものだけに置き換えるので、「戻るでモーダルを閉じる」
 *     仕組み(hooks/useCloseModalOnBack)が積んだ目印が消える。閉じたあとの「戻る」が1回
 *     空振りする(本番ビルドで再現した。2026-12-11)。
 * 対戦の追加(CreateMatchModalButton)と同じく、開閉の状態を見て、閉じたときに1回だけ呼ぶ。
 *
 * ■ 接続先の URL をブラウザで開いて送られてきた人には、何が起きたかを説明する
 * 接続先の URL は AI エージェントの設定に貼るものだが、ブラウザで開く人がいる(X のリンクを押す、
 * スマホの AI アプリに渡したらブラウザで開かれた、など)。core-apiserver はその人を
 * `/users?from=mcp` へ送る(utils/apiToken.ts の MCP_URL_OPENED_PARAM)。印が無かった頃は、
 * いつものトレーナー情報が開くだけで、着いた人には理由が分からなかった(2026-12-17、本番で
 * キーを発行した人が Google アプリから URL を開き、そのまま別の画面へ移っていた)。
 * 印はページ(サーバ側)が読んで渡す(最初の描画から説明を出し、あとから現れてずれないように)。
 * 印があれば、この欄までスクロールし、説明を出し、「つなぎ方」を開く。印は URL から消す
 * (「戻る」や読み込み直しで、同じ説明を何度も出さない。PlayerLinkCard の ?link_player=1 と同じ)。
 *
 * ■ 発行のモーダルが開いている間は、欄を消さない
 * 「無効・キーが無い → 何も出さない」は、モーダルごと消す。キーを表示している最中に、裏の
 * 取り直しがそう返すと(機能を止めた直後など)、控える前のキーが消える。開いている間は出したままにし、
 * 閉じたときに消す。
 */
export default function ApiTokenCard({
  initial,
  initialFetchedAt = null,
  mcpUrl,
  openedMcpUrl = false,
}: Props) {
  const { data, loading, error, retry, setData } = useSeededResource(
    "api_tokens",
    fetchApiTokens,
    initial ?? undefined,
  );
  const { isOpen, onOpen, onOpenChange } = useDisclosure();
  const [revokeTarget, setRevokeTarget] = useState<ApiTokenType | null>(null);
  const router = useRouter();

  // 接続先の URL をブラウザで開いて送られてきた人の扱い(上の「■ 接続先の URL を…」を参照)
  const cardRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDetailsElement>(null);
  const handledMcpUrl = useRef(false);
  // 機能が無効の間は「つなぎ方」が無いので、説明も出さない
  const showMcpUrlNotice = openedMcpUrl && data?.enabled === true;

  // 欄が出るかどうかが決まってから1回だけ(一覧の取得中は欄が無く、スクロールする先が無い。
  // 取り直しのたびにスクロールし直さない)。欄を出さない利用者でも、印は消す
  useEffect(() => {
    if (!openedMcpUrl || data === null || handledMcpUrl.current) return;
    handledMcpUrl.current = true;

    const params = new URLSearchParams(window.location.search);
    if (params.get(MCP_URL_OPENED_PARAM) === MCP_URL_OPENED_VALUE) {
      params.delete(MCP_URL_OPENED_PARAM);
      const query = params.toString();
      window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    }

    if (!data.enabled) return;

    if (guideRef.current) guideRef.current.open = true;
    // jsdom には scrollIntoView が無い
    cardRef.current?.scrollIntoView?.({ block: "start" });
  }, [openedMcpUrl, data]);

  // マウント直後に1回だけ、渡された一覧が取りたてでなければ裏で取り直す。サーバから
  // 渡されなかったとき(initial が null)は useSeededResource が自分で取りに行くので、何もしない。
  //
  // 使ったことの記録(noteServerSnapshot)は、マウント中に一覧が差し替わったとき(router.refresh)にも
  // 残す。差し替わった描画結果もルータキャッシュに残り、あとで「戻る」で使い回されるため
  const revalidated = useRef(false);
  useEffect(() => {
    const fresh = noteServerSnapshot("api_tokens", initialFetchedAt);
    if (revalidated.current) return;
    revalidated.current = true;
    if (initial !== null && !fresh) retry();
  }, [initial, initialFetchedAt, retry]);

  // 発行・無効化のあと。一覧はすぐ取り直し(ただの fetch なので、開いているモーダルに触らない)、
  // ルータキャッシュの描画結果を新しくするのは、モーダルが閉じてからにする
  const refreshPending = useRef(false);
  const refetchAfterChange = useCallback(() => {
    retry();
    refreshPending.current = true;
    // 対戦メモの案内(molecules/MatchMemoHint)は、キーの一覧を10分使い回す。持っていれば取り直させる
    void mutate(API_TOKENS_SWR_KEY);
  }, [retry]);

  const anyModalOpen = isOpen || revokeTarget !== null;
  useEffect(() => {
    if (anyModalOpen) return;
    if (!refreshPending.current) return;

    refreshPending.current = false;
    router.refresh();
  }, [anyModalOpen, router]);

  if (data === null) {
    // 取得中は出さない(出すかどうかがまだ決まらない)。失敗したら、取り直せるようにする
    if (!error) return null;

    return (
      <FetchErrorBox
        sizer={<ApiTokenCardSkeleton />}
        message={`${TITLE}の取得に失敗しました`}
        onRetry={retry}
        isRetrying={loading}
        variant="row"
      />
    );
  }

  const tokens = data.api_tokens;
  if (!data.enabled && tokens.length === 0 && !isOpen) return null;

  const usable = usableApiTokenCount(tokens);
  const isFull = usable >= data.limit;

  return (
    <>
      {/* scroll-mt-20 は、スクロールしてきたときに固定ヘッダーの下に潜らせないため */}
      <Card ref={cardRef} className="shadow-md scroll-mt-20">
        <CardBody className="flex flex-col gap-3 p-4">
          <CardHeading />

          {showMcpUrlNotice && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl bg-primary-50 p-3 text-xs leading-relaxed text-primary-700"
            >
              <LuInfo className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                いま開いた URL は、AI エージェントの設定に登録するための接続先で、ブラウザでは使えません。下の「つなぎ方」の手順で、アクセスキーと一緒に AI エージェントへ登録してください。
              </span>
            </div>
          )}

          <p className="text-xs leading-relaxed text-default-500">
            Muse などの AI エージェントに、あなたの対戦記録やデッキを読ませて、振り返りや分析を頼めます。AI に渡すのは読み取り専用のアクセスキーで、記録が書き換わることはありません。
          </p>

          {!data.enabled && (
            <div className="flex items-start gap-2 rounded-xl bg-warning-50 p-3 text-xs leading-relaxed text-warning-600">
              <LuTriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                現在、アクセスキーの発行と AI エージェントからの接続を一時的に停止しています。発行済みのキーの確認と無効化はできます。
              </span>
            </div>
          )}

          {tokens.length > 0 && (
            <ul className="flex flex-col gap-1.5" aria-label="アクセスキーの一覧">
              {tokens.map((token) => (
                <ApiTokenRow key={token.id} token={token} onRevoke={setRevokeTarget} />
              ))}
            </ul>
          )}

          {data.enabled && (
            <>
              <Button
                size="sm"
                variant="flat"
                color="primary"
                className="w-full font-bold"
                isDisabled={isFull}
                onPress={onOpen}
              >
                アクセスキーを発行する
              </Button>
              {isFull && (
                <span className="text-xs text-default-500">
                  使えるキーは{data.limit}本までです。発行するには、使っていないキーを無効にしてください。
                </span>
              )}

              <details ref={guideRef} className="group">
                <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-bold text-default-600 [&::-webkit-details-marker]:hidden">
                  <LuChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                  つなぎ方
                </summary>
                <div className="pt-2">
                  <ApiTokenConnectGuide mcpUrl={mcpUrl} showRecreateHint />
                </div>
              </details>
            </>
          )}
        </CardBody>
      </Card>

      <CreateApiTokenModal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        limit={data.limit}
        isFull={isFull}
        mcpUrl={mcpUrl}
        onCreated={(created) => {
          setData((prev) => (prev ? { ...prev, api_tokens: [...prev.api_tokens, created] } : prev));
          refetchAfterChange();
        }}
        // 断られた理由が一覧の古さにあることがある(ほかのタブで発行していて上限だった等)
        onFailed={retry}
      />

      <RevokeApiTokenModal
        token={revokeTarget}
        onClose={() => setRevokeTarget(null)}
        onFailed={retry}
        onRevoked={(id) => {
          setData((prev) =>
            prev
              ? { ...prev, api_tokens: prev.api_tokens.filter((token) => token.id !== id) }
              : prev,
          );
          refetchAfterChange();
        }}
      />
    </>
  );
}

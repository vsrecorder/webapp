"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { addToast } from "@heroui/react";
import { LuCheck, LuCopy } from "react-icons/lu";

import SegmentedButtons, { SegmentedOption } from "@app/components/molecules/SegmentedButtons";
import { musePrompt } from "@app/utils/apiToken";

/*
 * AI エージェント連携の「コピーできる1行」と「つなぎ方」。
 * ユーザページのカード(ApiTokenCard)と、発行直後の画面(CreateApiTokenModal)の両方で使う。
 */

type CopyRowProps = {
  // 何の値か(読み上げと、コピーのボタンの名前に使う)
  label: string;
  value: string;
  // コピーできたときのトーストの題
  copiedTitle: string;
  onCopied?: () => void;
  // 出たときに、コピーのボタンへフォーカスを移す(発行直後の画面で使う)
  focusOnMount?: boolean;
  // 改行を含む文(Muse に送る文)。改行をそのまま見せ、等幅にしない
  multiline?: boolean;
};

/*
 * 値と、その右のコピーのボタン。
 *
 * 値は select-all にしてある。クリップボードへ書けない環境(権限の無いアプリ内ブラウザなど)でも、
 * 長押しで全体を選んで写せるようにするため。iOS の writeText は利用者の操作の中で呼ぶ必要が
 * あるので、押したその場で呼び、間に await を挟まない。
 */
export function CopyRow({
  label,
  value,
  copiedTitle,
  onCopied,
  focusOnMount = false,
  multiline = false,
}: CopyRowProps) {
  const [copied, setCopied] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // 発行の画面は、発行できると中身がまるごと差し替わり、押した「発行」のボタンが消える。
  // フォーカスの行き先が無くなる(キーボードと読み上げの位置が画面の先頭へ戻る)ので、次に押す
  // コピーのボタンへ移す
  useEffect(() => {
    if (focusOnMount) buttonRef.current?.focus();
  }, [focusOnMount]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied?.();
      addToast({ title: copiedTitle, color: "success", timeout: 2000 });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      addToast({
        title: "コピーに失敗しました",
        description: "長押しで選択してコピーしてください",
        color: "danger",
        timeout: 4000,
      });
    }
  };

  return (
    <div className="flex items-stretch gap-1.5">
      {/* role が無い要素の aria-label は、読み上げで無視されることがある */}
      <span
        role="group"
        aria-label={label}
        className={`min-w-0 flex-1 select-all break-all rounded-xl bg-default-100 px-3 py-2 text-xs text-default-700 ${
          multiline ? "whitespace-pre-wrap leading-relaxed" : "font-mono"
        }`}
      >
        {value}
      </span>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${label}をコピーする`}
        onClick={handleCopy}
        className="flex w-10 shrink-0 items-center justify-center rounded-xl bg-default-100 text-default-600 transition-colors hover:bg-default-200"
      >
        {copied ? <LuCheck className="h-4 w-4 text-success" /> : <LuCopy className="h-4 w-4" />}
      </button>
    </div>
  );
}

type Props = {
  // 接続先(MCP エンドポイント)の URL
  mcpUrl: string;
  // つないだあとで新しい機能が使えないときの案内(コネクタの作り直し)も出すか。
  // カードの「つなぎ方」で出す。発行した直後の画面では出さない(これからつなぐ人には要らず、
  // キーの下が長くなるだけなので)
  showRecreateHint?: boolean;
};

type GuideTarget = "muse" | "other";

const GUIDE_TARGETS: readonly SegmentedOption<GuideTarget>[] = [
  { key: "muse", label: "Muse" },
  { key: "other", label: "ほかの AI エージェント" },
];

/*
 * 重ねて置く手順の1枚。選ばれていないときは visibility: hidden(場所は取ったまま)にする
 */
function GuidePanel({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div
      className={`col-start-1 row-start-1 ${active ? "" : "invisible"}`}
      aria-hidden={active ? undefined : true}
      inert={!active}
    >
      {children}
    </div>
  );
}

/*
 * つなぎ方。AI ごとの手順をタブで切り替える(最初は Muse)。両方を縦に並べると、発行直後の
 * 画面でキーの下が長くなり、自分に関係の無いほうまで読むことになるため。切り替えの見た目は、
 * 発行の画面の「有効期限」と同じ部品(SegmentedButtons)にそろえる。
 *
 * Muse だけは、会話に送る文をそのまま載せる。Muse は設定の画面ではなく会話でコネクタを
 * 作るので、「どこに何を入れるか」では伝わらない(文面は運営者の指定。utils/apiToken.ts の musePrompt)。
 *
 * ほかの AI は画面の手順を書かない。AI ごとに画面が違い、変わりやすいので、どの AI でも共通の
 * 「何をどこへ入れるか」だけを書く(バトラボの /ai と同じ考え方)。
 *
 * アクセスキーは Muse に送る文に入れない。文は会話に残り、だれにでも見せられる形でコピーされるため。
 * キーは、返答で認証情報を求められたときに入れてもらう。
 *
 * コネクタの作り直しの案内(showRecreateHint)は、バトレコ側で AI に返せる内容を増やしたときのためのもの。
 * AI エージェント(Muse で確認)は、コネクタを作ったときの機能の一覧を使い続けるので、増やした機能は
 * 作り直すまで呼ばれない。作り直すにはキーをもう一度入れることになるが、キーは発行のときにしか
 * 見せていないので、手元に無ければ発行し直してもらう。
 */
export default function ApiTokenConnectGuide({ mcpUrl, showRecreateHint = false }: Props) {
  const [target, setTarget] = useState<GuideTarget>("muse");

  return (
    <div className="flex flex-col gap-3 text-xs leading-relaxed text-default-600">
      <SegmentedButtons
        ariaLabel="つなぐ AI エージェント"
        options={GUIDE_TARGETS}
        value={target}
        onChange={setTarget}
      />

      {/* 2つの手順を同じ場所に重ねて置き、選んでいないほうは見えなくするだけにする。高さは常に
          長いほうに揃うので、タブを切り替えてもモーダルの大きさが変わらず、下の「閉じる」の
          ボタンも動かない。見えないほうは inert と aria-hidden で、フォーカスも読み上げも届かない */}
      <div className="grid">
        <GuidePanel active={target === "muse"}>
          <ol className="flex list-decimal flex-col gap-2 pl-4">
            <li>
              Muse の新しい会話で、次の文を送ります。
              <div className="mt-1.5 -ml-4">
                <CopyRow
                  label="Muse に送る文"
                  value={musePrompt(mcpUrl)}
                  copiedTitle="Muse に送る文をコピーしました"
                  multiline
                />
              </div>
            </li>
            <li>返答で認証情報を求められたら、発行したアクセスキーを入力します。</li>
          </ol>
        </GuidePanel>
        <GuidePanel active={target === "other"}>
          <ol className="flex list-decimal flex-col gap-2 pl-4">
            <li>
              AI エージェントの設定（カスタムコネクタや MCP サーバの追加）に、次の接続先を登録します。
              <div className="mt-1.5 -ml-4">
                <CopyRow label="接続先のURL" value={mcpUrl} copiedTitle="接続先のURLをコピーしました" />
              </div>
            </li>
            <li>
              認証の方式は「Bearer トークン」を選び、発行したアクセスキーを入力します。ヘッダーを自分で指定する AI では、次の形にします。
              {/* バトレコが読むのは Authorization ヘッダーだけ。「API キー」方式は AI によって
                  X-API-Key など別のヘッダーで送るので、案内しない(送られても 401 になる) */}
              {/* 文の中に置くと単語の途中で折り返す(Author / ization)ので、1行で独立させる */}
              <span className="mt-1.5 -ml-4 block rounded-xl bg-default-100 px-3 py-2 font-mono text-xs text-default-700">
                Authorization: Bearer アクセスキー
              </span>
            </li>
          </ol>
        </GuidePanel>
      </div>

      {/* 実際につながったことを確かめた AI だけを書く(Muse は運営者、VS Code は本番のログで確認。
          2026-12-17)。キーを入れる欄の無い AI に URL を渡してしまう人がいたので、書いておく */}
      <p>
        接続を確かめた AI エージェントは、Muse と VS Code です。アクセスキーを登録できない AI エージェントには、つなげません。
      </p>

      <p>
        つながったら、「最近の対戦を振り返って」「よく負けている相手のデッキは？」のように聞いてください。
      </p>

      {showRecreateHint && (
        <p>
          あとから増えた機能が AI から使えないときは、AI エージェント側でコネクタ（接続の設定）を作り直してください。作り直すときは、アクセスキーをもう一度入力します。手元に残っていなければ、新しいキーを発行してください。
        </p>
      )}
    </div>
  );
}

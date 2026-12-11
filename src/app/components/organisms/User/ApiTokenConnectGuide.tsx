"use client";

import { useEffect, useRef, useState } from "react";
import { addToast } from "@heroui/react";
import { LuCheck, LuCopy } from "react-icons/lu";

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
};

/*
 * 値と、その右のコピーのボタン。
 *
 * 値は select-all にしてある。クリップボードへ書けない環境(権限の無いアプリ内ブラウザなど)でも、
 * 長押しで全体を選んで写せるようにするため。iOS の writeText は利用者の操作の中で呼ぶ必要が
 * あるので、押したその場で呼び、間に await を挟まない。
 */
export function CopyRow({ label, value, copiedTitle, onCopied, focusOnMount = false }: CopyRowProps) {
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
        className="min-w-0 flex-1 select-all break-all rounded-xl bg-default-100 px-3 py-2 font-mono text-xs text-default-700"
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
};

/*
 * つなぎ方。特定の AI の画面の手順は書かない。AI ごとに画面が違い、変わりやすいので、
 * どの AI でも共通の「何をどこへ入れるか」だけを書く(バトラボの /ai と同じ考え方)。
 */
export default function ApiTokenConnectGuide({ mcpUrl }: Props) {
  return (
    <ol className="flex list-decimal flex-col gap-2 pl-4 text-xs leading-relaxed text-default-600">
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
      <li>
        つながったら、「最近の対戦を振り返って」「よく負けている相手のデッキは？」のように聞いてください。
      </li>
    </ol>
  );
}

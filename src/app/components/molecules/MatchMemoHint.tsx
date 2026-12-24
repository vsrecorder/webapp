"use client";

import useSWR from "swr";
import { LuBot, LuLightbulb } from "react-icons/lu";

import { ApiTokenGetResponseType } from "@app/types/api_token";
import { API_TOKENS_SWR_KEY, usableApiTokenCount } from "@app/utils/apiToken";

// 案内を出し分けるためだけに読むので、思っていた形でなければ「分からない」として何も出さない
// (入力のフォームを、この案内のせいで壊さない)
async function fetchApiTokens(url: string): Promise<ApiTokenGetResponseType | null> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const body: unknown = await res.json().catch(() => null);
  if (
    typeof body !== "object" ||
    body === null ||
    typeof (body as ApiTokenGetResponseType).enabled !== "boolean" ||
    !Array.isArray((body as ApiTokenGetResponseType).api_tokens)
  ) {
    return null;
  }
  return body as ApiTokenGetResponseType;
}

/*
 * 対戦メモの下に出す、メモを付ける良さと AI エージェント連携の案内(2026-12-22、運営者の依頼)。
 *
 * 入力中のモーダルの中なので、設定の画面へのリンクは置かない(押すと入力中の対戦が消える)。
 * 設定の場所は文字で伝える。
 *
 * AI の行は、使えるキーを持っているかで出し分ける。
 *   - 持っていない … 連携するとメモをまとめて振り返れることと、設定の場所
 *   - 持っている   … AI への聞き方の例
 *   - 機能が止まっている・一覧が取れない(未ログインを含む) … 出さない
 */
export default function MatchMemoHint() {
  const { data } = useSWR(API_TOKENS_SWR_KEY, fetchApiTokens, {
    revalidateOnFocus: false,
    dedupingInterval: 10 * 60 * 1000,
    shouldRetryOnError: false,
  });

  const linked = data ? usableApiTokenCount(data.api_tokens) > 0 : false;
  const showAi = data?.enabled === true;

  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-default-50 px-3 py-2.5 text-xs leading-relaxed text-default-500">
      <p className="flex gap-1.5">
        <LuLightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>メモを残すと、負けの原因や次に試すことを、あとから見返せます。</span>
      </p>
      {showAi && (
        <p className="flex gap-1.5">
          <LuBot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {linked ? (
            <span>
              AI に「苦手なデッキに負けたときのメモをまとめて、対策を考えて」と聞くと、負け筋と対策を整理してくれます。
            </span>
          ) : (
            <span>
              AI エージェント連携を使うと、「事故が多いのはどのデッキ？」と聞くだけで、メモをまとめて振り返れます。設定はトレーナー情報の「AI エージェント連携」から。
            </span>
          )}
        </p>
      )}
    </div>
  );
}

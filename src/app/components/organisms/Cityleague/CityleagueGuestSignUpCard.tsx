"use client";

import Link from "next/link";

import { useSession } from "next-auth/react";

import { Button } from "@heroui/react";
import { sendGAEvent } from "@next/third-parties/google";

import { LuChevronRight, LuFilePen } from "react-icons/lu";

import { preloadSocialSignIn } from "@app/components/molecules/SignIn/LazySocialSignIn";

import { openSignUpPrompt } from "@app/utils/signUpPrompt";

/*
 * 大会結果の個別ページで、未ログインの人にだけ出す登録の案内。優勝の節のすぐ下に置く。
 *
 * 検索から個別ページに来た人は、ほとんどが登録せずに帰っていた(2026-11-30〜12-28 の本番ログ:
 * 検索からの着地 478 回のうち、ログインまで進んだのは 2 回。同じ期間のトップは 153 回のうち 32 回)。
 * ページの中に、バトレコが何のサービスかを伝える文と登録の入口が無かった(ヘッダーのボタンだけ)。
 *
 * 中身は大会によらず同じなので、骨格(CityleagueResultDetailSkeleton)にも同じ部品をそのまま置く。
 * 高さが変わる直しをしても、骨格と実体は一緒に変わる。
 *
 * ログイン中かどうかは useSession で見る。セッションはサーバから渡っている(Providers)ので、
 * サーバ描画の時点で決まり、あとから出たり消えたりしない。
 */
export default function CityleagueGuestSignUpCard() {
  const { status } = useSession();

  if (status !== "unauthenticated") return null;

  return (
    <aside
      aria-label="バトレコの紹介"
      className="flex flex-col gap-2.5 rounded-2xl border border-primary/20 bg-linear-to-r from-primary/10 to-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-lg text-primary">
          <LuFilePen />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm font-bold leading-snug">自分の対戦も、記録しませんか？</p>
          <p className="text-xs leading-relaxed text-default-600">
            バトレコは、ポケカの対戦記録を無料で残せるサービスです。使ったデッキ・相手のデッキ・勝敗を記録して、デッキごとの勝率を振り返れます。
          </p>
        </div>
      </div>

      {/* ボタンの列は、上の文の左端(アイコンの幅ぶん内側)にそろえる。幅 360px 未満では
          ボタンとリンクが 1 行に入りきらないので、字下げをやめて左端から並べる */}
      <div className="flex shrink-0 items-center gap-3 min-[360px]:pl-12 sm:pl-0">
        <Button
          size="sm"
          color="primary"
          className="font-bold"
          onPress={() => {
            sendGAEvent("event", "signup_cta_click", { placement: "cityleague_result_banner" });
            openSignUpPrompt("cityleague_result_banner");
          }}
          // 押し始めた時点で登録ボタン群(Firebase を含む)を読み始める(ヘッダーの新規登録と同じ)
          onPressStart={preloadSocialSignIn}
        >
          無料ではじめる
        </Button>
        <Link
          href="/"
          className="group inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-bold text-primary hover:underline"
        >
          バトレコについて
          <LuChevronRight className="shrink-0 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </aside>
  );
}

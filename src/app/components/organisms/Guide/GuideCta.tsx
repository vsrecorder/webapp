"use client";

import Link from "next/link";

import { useSession } from "next-auth/react";

import { Button } from "@heroui/react";
import { sendGAEvent } from "@next/third-parties/google";

import { LuChevronRight } from "react-icons/lu";

import { preloadSocialSignIn } from "@app/components/molecules/SignIn/LazySocialSignIn";

import { openSignUpPrompt } from "@app/utils/signUpPrompt";

type Props = {
  // 計測(GA の signup_cta_click の placement)に使う、ページごとの名前(例: guide_match-record)
  placement: string;
  // ログイン中の人に出す、そのページの機能への入口
  memberHref: string;
  memberLabel: string;
};

/*
 * 使い方のページ(/guide)の締めに置く入口。
 *
 * 未ログインの人には新規登録(ヘッダーの新規登録と同じモーダル。utils/signUpPrompt)、
 * ログイン中の人には、そのページで説明した機能そのものへのリンクを出す。
 * ログイン中かどうかはサーバから渡ったセッションで決まるので、あとから入れ替わらない。
 */
export default function GuideCta({ placement, memberHref, memberLabel }: Props) {
  const { status } = useSession();
  const isMember = status === "authenticated";

  return (
    <section
      aria-label={isMember ? "この機能を使う" : "バトレコをはじめる"}
      className="brand-gradient-soft flex flex-col items-center gap-3 rounded-3xl px-6 py-8 text-center lg:py-10"
    >
      <p className="text-lg font-black leading-snug lg:text-2xl">
        {isMember ? (
          "さっそく使ってみましょう"
        ) : (
          // 狭い幅では読点で折る(成り行きだと行末に「か？」だけが残る)
          <>
            <span className="inline-block">次の対戦から、</span>
            <span className="inline-block">記録をはじめませんか？</span>
          </>
        )}
      </p>
      {!isMember && (
        <p className="max-w-md text-balance text-xs leading-relaxed text-default-600 lg:text-sm">
          バトレコは、ポケカの対戦記録を無料で残せるサービスです。広告はありません。Google か X
          のアカウントで、すぐに使いはじめられます。
        </p>
      )}

      {isMember ? (
        <Link
          href={memberHref}
          className="group inline-flex h-10 items-center gap-1 rounded-medium bg-primary px-5 text-sm font-bold text-primary-foreground"
        >
          {memberLabel}
          <LuChevronRight className="shrink-0 transition-transform group-hover:translate-x-0.5" />
        </Link>
      ) : (
        <Button
          color="primary"
          className="px-6 font-bold"
          onPress={() => {
            sendGAEvent("event", "signup_cta_click", { placement });
            openSignUpPrompt("guide_page");
          }}
          // 押し始めた時点で登録ボタン群(Firebase を含む)を読み始める(ヘッダーの新規登録と同じ)
          onPressStart={preloadSocialSignIn}
        >
          無料ではじめる
        </Button>
      )}
    </section>
  );
}

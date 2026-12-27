"use client";

import Link from "next/link";

import { useSession } from "next-auth/react";

import { Button } from "@heroui/react";
import { sendGAEvent } from "@next/third-parties/google";

import { LuChevronRight, LuFilePen } from "react-icons/lu";

import { preloadSocialSignIn } from "@app/components/molecules/SignIn/LazySocialSignIn";

import {
  CityleagueUpcomingInfo,
  cityleagueUpcomingRecordCreatePath,
} from "@app/utils/cityleagueUpcoming";
import { openSignUpPrompt } from "@app/utils/signUpPrompt";

type Props = {
  upcoming: Pick<CityleagueUpcomingInfo, "id" | "dateParam">;
};

/*
 * 結果がまだ載っていない大会のページに置く、記録への入口。
 *
 * このページに来るのは、その大会に出る(出た)人が多い。ログイン中の人には、この大会を選んだ状態の
 * 記録の作成へのリンクを、未ログインの人には登録の入口を出す(登録が済むとこのページに戻るので、
 * そのあと同じ場所から記録を作れる)。
 *
 * 見出し・文・ボタンの段数はどちらも同じにして、高さをそろえる。ログイン中かどうかは
 * サーバから渡ったセッションで決まるので、あとから入れ替わらない。
 */
export default function CityleagueUpcomingRecordCard({ upcoming }: Props) {
  const { status } = useSession();
  const isMember = status === "authenticated";

  return (
    <aside
      aria-label="この大会の対戦を記録する"
      className="flex flex-col gap-2.5 rounded-2xl border border-primary/20 bg-linear-to-r from-primary/10 to-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-lg text-primary">
          <LuFilePen />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm font-bold leading-snug">この大会の対戦を、記録しませんか？</p>
          <p className="text-xs leading-relaxed text-default-600">
            {isMember
              ? "この大会を選んだ状態で、記録の作成を開きます。相手のデッキ・先攻後攻・勝敗を1戦ずつ残せます。"
              : "バトレコは、ポケカの対戦記録を無料で残せるサービスです。大会の対戦を1戦ずつ記録して、デッキごとの勝率を振り返れます。"}
          </p>
        </div>
      </div>

      {/* ボタンの列は、上の文の左端(アイコンの幅ぶん内側)にそろえる(結果のページの登録の案内と同じ) */}
      <div className="flex shrink-0 items-center gap-3 min-[360px]:pl-12 sm:pl-0">
        {isMember ? (
          <Link
            href={cityleagueUpcomingRecordCreatePath(upcoming)}
            className="inline-flex h-8 items-center whitespace-nowrap rounded-small bg-primary px-3 text-xs font-bold text-primary-foreground"
          >
            この大会の記録を作成する
          </Link>
        ) : (
          <>
            <Button
              size="sm"
              color="primary"
              className="font-bold"
              onPress={() => {
                sendGAEvent("event", "signup_cta_click", { placement: "cityleague_upcoming" });
                openSignUpPrompt("cityleague_upcoming");
              }}
              // 押し始めた時点で登録ボタン群(Firebase を含む)を読み始める(ヘッダーの新規登録と同じ)
              onPressStart={preloadSocialSignIn}
            >
              無料ではじめる
            </Button>
            <Link
              href="/guide/match-record"
              className="group inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-bold text-primary hover:underline"
            >
              対戦記録のつけ方
              <LuChevronRight className="shrink-0 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </>
        )}
      </div>
    </aside>
  );
}

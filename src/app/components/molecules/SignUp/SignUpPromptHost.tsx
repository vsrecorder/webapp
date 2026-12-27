"use client";

import { ReactNode, useSyncExternalStore } from "react";

import {
  SignUpPromptSource,
  closeSignUpPrompt,
  getServerSignUpPromptState,
  getSignUpPromptState,
  subscribeSignUpPrompt,
} from "@app/utils/signUpPrompt";

import SignUpModal from "./SignUpModal";

type Props = {
  iconUrl: string;
  isDevEnv: boolean;
};

// どこから開いたかに応じて添える一言。登録が済むと今のページへ戻る(SocialSignIn)ので、
// 入賞デッキのモーダルから来た人には、戻ったあとの続きを先に伝える
const INTRO: Partial<Record<SignUpPromptSource, ReactNode>> = {
  cityleague_deck_modal:
    "登録が済むとこのページに戻ります。入賞デッキを開くと「このデッキコードでデッキを登録」が使えます。",
};

/*
 * ページの中の登録の案内(openSignUpPrompt)から開く、新規登録のモーダル。
 * 未ログインのヘッダー(GuestAuthButtons)に 1 つだけ置く。
 */
export default function SignUpPromptHost({ iconUrl, isDevEnv }: Props) {
  const { isOpen, source } = useSyncExternalStore(
    subscribeSignUpPrompt,
    getSignUpPromptState,
    getServerSignUpPromptState,
  );

  return (
    <SignUpModal
      isOpen={isOpen}
      onOpenChange={closeSignUpPrompt}
      iconUrl={iconUrl}
      isDevEnv={isDevEnv}
      intro={source ? INTRO[source] : undefined}
    />
  );
}

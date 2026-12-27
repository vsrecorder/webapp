"use client";

import { ReactNode, useState } from "react";

import Image from "next/image";
import Link from "next/link";

import { ModalContent, ModalBody, ModalFooter } from "@heroui/react";

import { Modal } from "@app/components/atoms/AppModal";

import SocialSignIn from "../SignIn/LazySocialSignIn";

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  iconUrl: string;
  isDevEnv: boolean;
  // 登録ボタンの上に添える説明(どこから開いたかに応じた一言)。無ければ出さない
  intro?: ReactNode;
};

/*
 * 新規登録のモーダル。ヘッダーの「新規登録」(スマホ・PC)と、ページの中の登録の案内
 * (SignUpPromptHost)で同じものを出す。
 * 登録の処理中(成功後のリダイレクト待ちを含む)は閉じられないようにする。
 */
export default function SignUpModal({ isOpen, onOpenChange, iconUrl, isDevEnv, intro }: Props) {
  const [isSigningIn, setIsSigningIn] = useState(false);

  return (
    <Modal
      backdrop="blur"
      placement="center"
      size="sm"
      hideCloseButton
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={!isSigningIn}
      isKeyboardDismissDisabled={isSigningIn}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <div
              className={`px-6 pt-8 pb-7 flex flex-col items-center gap-3 rounded-t-xl ${
                isDevEnv
                  ? "bg-linear-to-br from-orange-500 via-orange-600 to-amber-700"
                  : "bg-linear-to-br from-blue-600 via-indigo-600 to-violet-700"
              }`}
            >
              <div className="w-14 h-14 relative">
                <Image
                  src={iconUrl}
                  alt="バトレコ"
                  fill
                  // モーダルを開いたときにだけ描画されるので、head に preload を
                  // 入れても間に合わない。遅延読み込みを外すだけにする。
                  loading="eager"
                  sizes="56px"
                  className="object-contain rounded-xl shadow-lg"
                />
              </div>
              <div className="text-center">
                <p className="text-white font-bold text-lg leading-tight">バトレコ</p>
                <p className="text-white/70 text-xs mt-1">
                  ポケカの対戦を、記録しよう。
                </p>
              </div>
            </div>

            <ModalBody className="px-6 pt-6 pb-2 flex flex-col gap-4">
              <p className="text-center text-sm text-default-500">
                アカウントで新規登録
              </p>
              {intro && (
                <p className="text-center text-xs text-default-500 leading-relaxed">{intro}</p>
              )}
              <SocialSignIn mode="signup" onLoadingChange={setIsSigningIn} onClose={onClose} />
              <p className="text-center text-xs text-default-400 leading-relaxed">
                登録することで、バトレコの{" "}
                <Link
                  href="/terms"
                  onClick={onClose}
                  className="text-primary hover:underline underline-offset-2"
                >
                  利用規約
                </Link>{" "}
                および{" "}
                <Link
                  href="/privacy"
                  onClick={onClose}
                  className="text-primary hover:underline underline-offset-2"
                >
                  プライバシーポリシー
                </Link>{" "}
                に同意したものとみなされます。
              </p>
            </ModalBody>

            <ModalFooter />
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

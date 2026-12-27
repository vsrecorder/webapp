"use client";

import { useDisclosure } from "@heroui/react";
import { Button } from "@heroui/react";

import { preloadSocialSignIn } from "../SignIn/LazySocialSignIn";
import SignUpModal from "./SignUpModal";

type Props = {
  iconUrl: string;
  isDevEnv: boolean;
};

export default function DesktopSignUp({ iconUrl, isDevEnv }: Props) {
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  return (
    <div className="hidden lg:block">
      <Button
        size="sm"
        onPress={onOpen}
        // 押し始めた時点でログインボタン群(Firebase を含む)を読み始める。
        // 指を離してモーダルが開く頃には読み終わっている
        onPressStart={preloadSocialSignIn}
        className="bg-white text-indigo-600 font-semibold shadow-sm"
      >
        新規登録
      </Button>

      <SignUpModal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        iconUrl={iconUrl}
        isDevEnv={isDevEnv}
      />
    </div>
  );
}

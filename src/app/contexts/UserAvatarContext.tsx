"use client";

import { createContext, useContext, useState, ReactNode } from "react";

/*
 * この画面(SPA のセッション)で変えたばかりのアイコンと名前を、ヘッダーのユーザメニューへ渡す。
 *
 * ヘッダーは共通レイアウトにあり、画面を移っても描き直されない。サーバが渡した値だけを出すと、
 * プロフィールを変えても、読み込み直すまでメニューに前のアイコン・名前が残る。
 * どちらも null は「この画面ではまだ変えていない」(サーバが渡した値を出す)。
 */
type UserAvatarContextType = {
  avatarUrl: string | null;
  setAvatarUrl: (url: string) => void;
  name: string | null;
  setName: (name: string) => void;
};

const UserAvatarContext = createContext<UserAvatarContextType>({
  avatarUrl: null,
  setAvatarUrl: () => {},
  name: null,
  setName: () => {},
});

export function UserAvatarProvider({ children }: { children: ReactNode }) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  return (
    <UserAvatarContext.Provider value={{ avatarUrl, setAvatarUrl, name, setName }}>
      {children}
    </UserAvatarContext.Provider>
  );
}

export function useUserAvatar() {
  return useContext(UserAvatarContext);
}

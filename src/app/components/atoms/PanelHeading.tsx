import type { ReactNode } from "react";
import type { IconType } from "react-icons";

type Props = {
  // 見出しの左に置くアイコン(react-icons)。大きさと色はここで揃えるので、呼び出し側では指定しない
  icon: IconType;
  children: ReactNode;
};

/*
 * トレーナー情報のページに並ぶパネル(プレイヤーズクラブとの連携・Myジム・AI エージェント連携・
 * 通知)の見出し。
 *
 * 以前は各パネルが同じクラスを書き写していて、通知のパネルだけ文字とアイコンが大きく、色も
 * 違っていた。見出しの見た目はここの1か所で決める。
 */
export default function PanelHeading({ icon: Icon, children }: Props) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-4 w-4 shrink-0 text-default-400" />
      <span className="text-[0.5625rem] font-bold uppercase tracking-widest text-default-400">
        {children}
      </span>
    </div>
  );
}

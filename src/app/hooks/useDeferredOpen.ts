"use client";

import { useDeferredValue, useState } from "react";

/*
 * モーダル・メニュー・ポップオーバーを「開く」ときの描画を、タップへの応答から切り離す。
 *
 * HeroUI の重なり物は、開く瞬間に中身をまるごとマウントする(部品のクラスの組み立て、react-aria の
 * フォーカス管理、位置合わせのためのレイアウトの読み取り、framer-motion の準備)。開くタップの
 * イベント処理の中でこれを同期で描くと、その間ブラウザは画面を更新できない。本番ビルド・CPU 4 倍絞りの
 * 実測(2026-12-28)では、通知・ユーザーメニュー・テーマ設定・絞り込み・カレンダーのどれも、タップから
 * 次の描画まで 180〜300ms かかっていた(Search Console の「INP 200ms 超」の主因のひとつ)。
 *
 * useDeferredValue を通すと、React はまず「まだ閉じている」まま今の更新を確定させて画面を返し
 * (押したボタンの反応はここで出る)、開いた姿は直後に、細切れに中断できる描画で作る。
 * タップへの応答が早くなる代わりに、開ききるまでは少し延びる(同じ条件の実測で 70〜110ms)。
 *
 * 閉じるほうは遅らせない(isOpen が false になったら、その場で false を返す)。閉じる操作は軽く、
 * 外側のタップを吸う層の後始末(utils/closingBackdrop)など、閉じた瞬間を前提にした処理があるため。
 */
export function useDeferredOpen(isOpen: boolean): boolean {
  const deferred = useDeferredValue(isOpen);

  return isOpen && deferred;
}

/*
 * HeroUI の重なり物(Modal / Dropdown / Popover)へ渡す isOpen を、開くときだけ遅らせたものにする。
 *
 * 呼び出し側が isOpen を渡していない(HeroUI に開閉を任せている)ものは、開く更新が HeroUI の中で
 * 起きるので外から遅らせられない。ここで開閉を預かり、制御された形にして渡す。
 *
 * 返り値: [HeroUI へ渡す isOpen, onOpenChange の中で呼ぶ関数]
 */
export function useDeferredOverlayOpen(
  isOpen: boolean | undefined,
  defaultOpen: boolean | undefined,
): [boolean, (open: boolean) => void] {
  const [innerOpen, setInnerOpen] = useState(defaultOpen ?? false);
  const isControlled = isOpen !== undefined;
  const deferredOpen = useDeferredOpen(isControlled ? isOpen : innerOpen);

  // 呼び出し側が isOpen を持っているときも呼んでよい(預かっている値は使われない)
  return [deferredOpen, setInnerOpen];
}

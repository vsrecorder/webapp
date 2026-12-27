"use client";

import Select, { type GroupBase, type Props } from "react-select";

import { useDeferredOverlayOpen } from "@app/hooks/useDeferredOpen";

/*
 * メニューを開く描画を、開くタップの応答から切り離した react-select。使い方は react-select と同じ。
 *
 * react-select はメニューを開いた瞬間に候補を全件描く。デッキの選択では1件ごとにスプライトと画像があり、
 * タップの処理の中で同期で描くと、件数に比例して画面の更新が遅れる(本番ビルド・CPU 4 倍絞りの実測で、
 * デッキ 21 件のとき 130〜230ms。2026-12-28)。
 *
 * 遅らせるのはメニューの描画だけ。入力欄へのフォーカスはタップの処理の中で済むので、
 * iOS でもキーボードは今までどおり開く。閉じるほうは遅らせない(hooks/useDeferredOpen)。
 */
export default function AppSelect<
  Option,
  IsMulti extends boolean = false,
  Group extends GroupBase<Option> = GroupBase<Option>,
>({
  menuIsOpen,
  defaultMenuIsOpen,
  onMenuOpen,
  onMenuClose,
  ...props
}: Props<Option, IsMulti, Group>) {
  const [deferredOpen, noteOpenChange] = useDeferredOverlayOpen(menuIsOpen, defaultMenuIsOpen);

  return (
    <Select
      {...props}
      menuIsOpen={deferredOpen}
      onMenuOpen={() => {
        noteOpenChange(true);
        onMenuOpen?.();
      }}
      onMenuClose={() => {
        noteOpenChange(false);
        onMenuClose?.();
      }}
    />
  );
}

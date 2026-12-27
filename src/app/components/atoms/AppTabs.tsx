"use client";

import { startTransition, useOptimistic } from "react";

import { Tabs as HeroUITabs, type TabsProps } from "@heroui/react";

/*
 * 中身の描き替えを、タブを押した応答から切り離した Tabs。
 * 一覧を切り替えるタブ(記録一覧・大会結果一覧など、切り替えで大きな中身を描くもの)に使う
 * (Tab はそのまま @heroui/react から)。
 *
 * 呼び出し側の onSelectionChange は、選ばれたタブを state に入れて中身を描き替える。これをタップの
 * イベント処理の中で同期で描くと、一覧が描き終わるまでブラウザは画面を更新できず、タブの印も動かない。
 * 本番ビルド・CPU 4 倍絞りの実測(2026-12-28)では、記録一覧のタブで 160〜176ms、大会結果一覧のタブで
 * 250〜290ms、タップから次の描画までかかっていた(Search Console の「INP 200ms 超」の一因)。
 *
 * ここでは、
 *
 *   - タブの印(選択中の見た目)は、押した直後に動かす(useOptimistic)
 *   - 呼び出し側の state の更新は transition に入れる。中身は細切れに中断できる描画になり、
 *     描いている間もブラウザは画面を更新できる
 *
 * 中身は印より少し遅れて替わる。
 *
 * 入力フォームの中のタブ(対戦の入力・記録作成など)には使わない。あちらは選んだタブを送信の内容に
 * 使うので、state の反映が一瞬でも遅れると、押した直後の送信が前のタブの値を使い得る。
 *
 * 中身が Suspense で待つ作り(lazy・use)のときは、待っている間は前のタブの中身が出たままになる
 * (transition は fallback を出さない)。そういうタブには使わないか、中身の側で読み込み中を描く。
 */
export function Tabs<T extends object>({ selectedKey, onSelectionChange, ...props }: TabsProps<T>) {
  // 押した直後に見せる選択。transition が終わると、呼び出し側の selectedKey に戻る(同じ値になっている)
  const [shownKey, setShownKey] = useOptimistic(selectedKey);

  return (
    <HeroUITabs
      {...props}
      selectedKey={shownKey}
      onSelectionChange={(key) => {
        startTransition(() => {
          setShownKey(key);
          onSelectionChange?.(key);
        });
      }}
    />
  );
}

"use client";

import { Skeleton } from "@heroui/react";
import { LuBookPlus } from "react-icons/lu";

/*
 * あるバージョンを元に、新しいバージョンを作るボタン。押すと「新しいバージョンを作成」
 * (Modal/CreateDeckCodeModal)を、そのバージョンを基準(差分・タグ・アイコンの引き継ぎ元)にして開く。
 *
 * バージョン履歴(Modal/DisplayDeckCodes)の各バージョンと、デッキ詳細の「デッキ」のカード
 * (DeckVersionPanel)で同じものを使う。
 */
export default function CreateFromVersionButton({ onPress }: { onPress?: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-primary/40 bg-primary/5 py-2 text-tiny font-bold text-primary active:opacity-70"
    >
      <LuBookPlus className="text-sm" />
      このバージョンから新しく作成
    </button>
  );
}

// 骨格。実物を見えない形で敷いて同じ大きさの箱にする。押せるものなので inert で触れないようにする
export function CreateFromVersionButtonSkeleton() {
  return (
    <Skeleton aria-hidden className="rounded-lg">
      <div inert>
        <CreateFromVersionButton />
      </div>
    </Skeleton>
  );
}

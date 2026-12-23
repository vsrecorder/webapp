import { LuShare2 } from "react-icons/lu";

import BackLink from "@app/components/molecules/BackLink";
import PinnedBar from "@app/components/molecules/PinnedBar";

/*
 * デッキ詳細(DeckById)と、その骨格(Skeleton/DeckDetailSkeleton)の両方で出す、
 * データに依らない部分。実物をそのまま共有し、骨格から切り替わっても動かないようにする。
 */

type TopBarProps = {
  // 渡さなければ「シェア」は押せない見た目になる(骨格)
  onShare?: () => void;
  shareDisabled?: boolean;
};

/*
 * 上部バー：左に「デッキ一覧」への戻る導線、右に「シェアする」。スクロールしても
 * 追従させる(PinnedBar。sticky にしない理由はそちら)。シェアをここに置くのは、
 * ヘッダーカードの右上に置くと、この固定バー（z-40）にスクロール時に覆われて
 * 隠れてしまうため（常時タップできる位置にする）。
 */
export function DeckDetailTopBar({ onShare, shareDisabled = false }: TopBarProps) {
  return (
    <PinnedBar className="flex items-center justify-between">
      <BackLink href="/decks" label="デッキ一覧" />
      {/* シェア：記録情報のシェアと同じく、プライマリ色で強調した独立ボタン。
          寸法(余白・文字・アイコン)は左の BackLink に合わせ、同じ大きさの対で見せる */}
      <button
        type="button"
        onClick={onShare}
        disabled={shareDisabled || !onShare}
        aria-label="このデッキをシェアする"
        /* 左の BackLink と同じ大きさ・同じ浮きにする。あちらが使う bg-content1 は
           ダークでだけ 1px の境界線を持ち(実測: ライト 32px / ダーク 34px)、
           その白い縁と影で浮いて見える。こちらも同じ境界線(実測 rgba(255,255,255,0.3))と
           shadow-small を置いて揃える */
        className="inline-flex items-center gap-1 rounded-full border-white/30 bg-primary/10 py-1.5 pl-2 pr-3.5 text-sm font-bold text-primary shadow-small active:opacity-70 disabled:opacity-50 dark:border"
      >
        <LuShare2 className="shrink-0 text-base" />
        <span className="truncate">シェア</span>
      </button>
    </PinnedBar>
  );
}

// NFC活用のヒント(「ページのURLをコピー」の下)
export function DeckPageUrlHint() {
  return (
    <p className="-mt-1.5 px-1 text-[0.625rem] text-default-400">
      NFCタグに書き込むと、かざすだけでこのページを開いて素早く記録を追加できます。
    </p>
  );
}

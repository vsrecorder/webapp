import { FaXTwitter } from "react-icons/fa6";
import { LuLink } from "react-icons/lu";

import BackLink from "@app/components/molecules/BackLink";
import PinnedBar from "@app/components/molecules/PinnedBar";

type Props = {
  // 骨格では渡さない(骨格全体を inert にして押せなくしてある)
  onPostToX?: () => void;
  onCopyLink?: () => void;
};

const SHARE_BUTTON_CLASS =
  "flex h-8 w-8 items-center justify-center rounded-full bg-content1 text-default-600 shadow-small hover:text-default-800 active:opacity-70";

/*
 * シティリーグ個別ページの先頭の固定バー(戻るリンク＋シェア)。
 * 中身がどの大会でも同じなので、骨格(CityleagueResultDetailSkeleton)もこの実物を出す。
 *
 * SEO流入で直接開かれることが多いため、一覧への導線を先頭に置く。
 * 入賞者が16名並ぶと縦に長くなるので、スクロールしても常に戻れるようヘッダーの直下に
 * 固定する(PinnedBar。sticky にしない理由はそちら)。
 */
export default function CityleagueResultTopBar({ onPostToX, onCopyLink }: Props) {
  return (
    // 上の余白 pt-3 は、列が持っていた pt-1 とバーの py-2 を合わせたもの
    // (列の先頭にバーが来るので列側は持たない)
    <PinnedBar className="flex items-center justify-between gap-2 pt-3">
      <BackLink href="/cityleague_results" label="シティリーグ結果一覧" />

      {/* このページのシェア。戻る導線と同じ高さ(2rem)・同じ見た目の丸ボタンにして、
          スクロールしても常に押せるようにする */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          aria-label="この大会結果を X にポストする"
          onClick={onPostToX}
          className={SHARE_BUTTON_CLASS}
        >
          <FaXTwitter className="text-sm" />
        </button>
        <button
          type="button"
          aria-label="この大会結果のリンクをコピーする"
          onClick={onCopyLink}
          className={SHARE_BUTTON_CLASS}
        >
          <LuLink className="text-base" />
        </button>
      </div>
    </PinnedBar>
  );
}

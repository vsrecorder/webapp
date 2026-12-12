import { LuFolderX } from "react-icons/lu";

import BackLink from "@app/components/molecules/BackLink";

/*
 * デッキ詳細(/decks/[id])を出せないときの表示。
 *
 * デッキ詳細は持ち主だけのページ(戦績・きずな・編集や削除の操作は、開いた本人のデッキとして出す)。
 * 共有された URL や NFC タグから他人のデッキを開くと、以前は
 *   ・非公開のデッキ … 「データの取得に失敗しました」と再読み込み(直らない)
 *   ・公開デッキ     … 開いた人の戦績で数えた「まだ対戦記録がありません」と、押しても断られる操作
 * が出ていた。どちらもここに揃える。
 *
 * 他人のデッキか・非公開か・存在しないかは区別して伝えない(ID からデッキの有無を探れないように)。
 * サーバ部品(not-found.tsx)とクライアント部品(DeckById)の両方から使うので、フックは使わない。
 */
export default function DeckUnavailable() {
  return (
    <div className="pb-3 mx-auto flex w-full max-w-2xl flex-col gap-3">
      <BackLink href="/decks" label="デッキ一覧" />
      <div className="flex flex-col items-center gap-2 rounded-xl bg-content1 px-4 py-10 text-center shadow-small">
        <LuFolderX className="text-3xl text-default-400" />
        <p className="font-bold text-medium">このデッキは表示できません</p>
        <p className="text-tiny text-default-500">
          削除されたか、ほかの方のデッキの可能性があります。
          <br />
          デッキ詳細は、デッキを登録したご本人だけが開けます。
        </p>
      </div>
    </div>
  );
}

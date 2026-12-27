import { LuFileX } from "react-icons/lu";

import BackLink from "@app/components/molecules/BackLink";

/*
 * 記録の詳細(/records/[id])を出せないときの表示。
 *
 * 削除した記録を履歴から開いたときや、ほかの方の記録の URL を開いたときは、以前は
 * 「データの取得に失敗しました」と再読み込みのボタンが出ていた。何度押しても直らないので、
 * 取得の失敗(FetchError)とは分けて、記録一覧へ戻れる表示にする(デッキ詳細の DeckUnavailable と同じ形)。
 *
 * 他人の記録か・削除済みか・存在しないかは区別して伝えない(ID から記録の有無を探れないように)。
 */
export default function RecordUnavailable() {
  return (
    <div className="pb-3 mx-auto flex w-full max-w-2xl flex-col gap-3">
      <BackLink href="/records" label="記録一覧" />
      <div className="flex flex-col items-center gap-2 rounded-xl bg-content1 px-4 py-10 text-center shadow-small">
        <LuFileX className="text-3xl text-default-400" />
        <p className="font-bold text-medium">この記録は表示できません</p>
        <p className="text-tiny text-default-500">
          {/* 幅 320px では「…可能性がありま／す。」と1文字だけ折れるので、読点の位置で改行する */}
          <span className="inline-block">削除されたか、</span>
          <span className="inline-block">ほかの方の記録の可能性があります。</span>
          <br />
          <span className="inline-block">記録の詳細は、</span>
          <span className="inline-block">記録したご本人だけが開けます。</span>
        </p>
      </div>
    </div>
  );
}

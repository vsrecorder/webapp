"use client";

import DeckSprites from "@app/components/molecules/DeckSprites";

import { DeckArchetypeType } from "@app/types/deck_archetype";

type Props = {
  archetype: DeckArchetypeType;
  // スプライト 1 枠の一辺(px)。デッキ一覧のギャラリー表示と同じ 48
  size?: number;
  // 未分類(label が null)のときに名前の行へ出す文言。デッキコードが無い入賞では「デッキコード未掲載」
  unclassifiedName?: string;
};

/*
 * 入賞デッキの種類(バトラボのデッキ分類)を、スプライトを上・名前を下に中央揃えで出す。
 *
 * デッキ一覧のギャラリー表示(DeckCard)と同じ形で、
 * デッキ画像の上に置く。画像に重ねる形にしないのは、デッキ画像は明るいことが多く
 * 重ね文字が読みづらいため(ギャラリー表示と同じ判断)。
 *
 * 主デッキ名は text-large の太字、型の名前(「バシャーモ型」)はその下の行に text-tiny で出す。
 * 型の行は leading-4 で 16px に固定する(内容によらず高さを変えず、骨格との一致を保つ)。
 * 型名の無いデッキでは空の行になり、そのぶん名前と画像のあいだが開くので、文字に対して最小の高さにしてある。
 * 型を持たない主デッキでも型の行は空けたままにする(ギャラリー表示がタグの無いデッキでも
 * タグの行を空けておくのと同じ)。同じ大会の中で型の有無によってカードの高さが変わると、
 * Swiper の高さが一番高いカードに合わせられて他のカードの下に余白が出るため。
 * 名前は折り返さない(truncate)ため、min-w-0 が無いと最小コンテンツ幅が名前の全長まで
 * 広がってカードごと横に伸びる(ギャラリー表示と同じ注意)。
 *
 * 未分類(索引にはあるが、どの主デッキにも当たらない)は unknown の 2 枠と「デッキ名：不明」で出す。
 * 出さない選択もあるが、同じ大会の中で有無が混ざると高さが揃わず、「分類が無い」のか
 * 「取れなかった」のかも見分けられない。取れなかった(索引に無い)ときは呼び出し側が
 * この部品ごと出さないので、両者は見た目で区別できる。
 * 名前の行は text-large と同じ 28px にして、分類の有無でも高さが変わらないようにする。
 * デッキコードが無い入賞も同じ形(unknown の 2 枠)で出し、文言だけ unclassifiedName で差し替える。
 *
 * 高さは スプライト 48 + gap 4 + 名前 28 + 型 16 = 96px。骨格(CityleagueResultCardSkeleton)が
 * 同じ寸法で枠を取っているので、変えるときは両方直すこと。
 */
export default function DeckArchetypeLabel({
  archetype,
  size = 48,
  unclassifiedName = "デッキ名：不明",
}: Props) {
  // position は持たせない(添字で 1 枠目・2 枠目に入る)。3 体以上の定義でも先頭 2 体だけ出す
  // 名前(alt に使うポケモン名)は、サーバで引けていれば分類に付いてくる
  const sprites = archetype.sprites.map((id, index) => ({
    id,
    name: archetype.spriteNames?.[index] || undefined,
  }));

  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-1">
      {/* 空き枠(1 体だけの定義の 2 枠目・未分類)は飾り。何のデッキかは下の名前が伝える */}
      <DeckSprites sprites={sprites} size={size} decorativeWhenEmpty />
      <div className="flex w-full min-w-0 flex-col items-center">
        {archetype.label ? (
          <div className="w-full min-w-0 truncate text-center font-bold text-large">
            {archetype.archetypeName}
          </div>
        ) : (
          <div className="flex h-7 items-center justify-center font-bold text-medium text-default-400">
            {unclassifiedName}
          </div>
        )}
        {/* 型の行。無くても高さ(h-4)を空けたままにする */}
        <div className="h-4 w-full min-w-0 truncate text-center font-bold text-tiny leading-4 text-default-500">
          {archetype.variantName}
        </div>
      </div>
    </div>
  );
}

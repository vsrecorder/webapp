"use client";

import { LuLayers } from "react-icons/lu";

import { DeckCodeType } from "@app/types/deck_code";
import CopyableDeckCode from "@app/components/atoms/CopyableDeckCode";
import ZoomableDeckImage from "@app/components/atoms/ZoomableDeckImage";

type Props = {
  deckcode: DeckCodeType | null;
  // deckcodeが紐づくデッキに登録済みの総バージョン数（取得中はnull）
  // deckcodeがnullのとき、「デッキに既存バージョンがあるか」の判定に使う
  totalVersionCount?: number | null;
  // デッキにバージョンが1件も無いとき、「デッキのバージョンを作成」CTAから呼ばれる
  onCreateVersion?: () => void;
  // デッキに既存バージョンはあるが、このdeckcodeが未選択のとき、
  // 「既存バージョンを使用したバージョンとして登録」CTAから呼ばれる
  onSelectExistingVersion?: () => void;
  // デッキ画像を別所（ギャラリー表示のヒーロー画像）で表示する場合に true。
  // このとき画像を省き、デッキコードのみ描画する。
  hideImage?: boolean;
  // デッキコードを別所（カードリストの下など）へ配置する場合に true。
  // このとき画像のみ描画し、デッキコード欄を省く。
  hideCode?: boolean;
  // アーカイブしたデッキでは新しいバージョンを作成できないため、
  // バージョン作成CTAはグレーアウトした非活性表示に差し替える
  isArchived?: boolean;
};

export default function DeckCodeCard({
  deckcode,
  totalVersionCount = null,
  onCreateVersion,
  onSelectExistingVersion,
  hideImage = false,
  hideCode = false,
  isArchived = false,
}: Props) {
  if (!deckcode || !deckcode.code) {
    // 既存バージョンの登録を促す案内(見出しが2行)と入れ替わりうる場所では、見出しを同じ高さにする。
    // どちらになるかはバージョン数が届くまで分からず、骨格(UsedDeckEmptySkeleton)も1つで済む
    const titleClassName = `font-bold text-tiny ${
      onSelectExistingVersion ? "flex min-h-8 items-center" : ""
    }`;

    // デッキ自体には既にバージョンが存在する（＝このdeckcode欄が未選択なだけ）場合は、
    // 新規作成ではなく既存バージョンの登録を促す
    if (totalVersionCount !== null && totalVersionCount > 0) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectExistingVersion?.();
          }}
          className="group w-full flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-success/40 bg-success/5 px-4 py-6 transition-colors hover:border-success/70 hover:bg-success/10 active:opacity-80"
        >
          <div className="w-10 h-10 rounded-full bg-success/10 flex items-center justify-center transition-colors group-hover:bg-success/20">
            <LuLayers className="text-xl text-success" />
          </div>
          <div className="font-bold text-tiny text-success">
            バージョンがあります。
            <br />
            使用したバージョンとして登録しよう。
          </div>
          <div className="text-tiny text-default-400 text-center">
            登録済みのバージョンをこの記録に紐づけると
            <br />
            使用したカード構成まで記録できます
          </div>
        </button>
      );
    }

    // アーカイブしたデッキは新しいバージョンを作成できないため、
    // CTAではなくグレーアウトした非活性の案内を出す
    if (isArchived) {
      return (
        <div className="w-full flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-default-200 bg-default-50 px-4 py-6 text-default-300">
          <div className="w-10 h-10 rounded-full bg-default-100 flex items-center justify-center">
            <LuLayers className="text-xl" />
          </div>
          <div className={titleClassName}>バージョンがありません</div>
          <div className="text-tiny text-center">
            アーカイブしたデッキでは
            <br />
            新しいバージョンを作成できません
          </div>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onCreateVersion?.();
        }}
        className="group w-full flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 px-4 py-6 transition-colors hover:border-primary/60 hover:bg-primary/10 active:opacity-80"
      >
        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center transition-colors group-hover:bg-primary/20">
          <LuLayers className="text-xl text-primary" />
        </div>
        <div className={`${titleClassName} text-primary`}>
          デッキのバージョンを作成しよう
        </div>
        <div className="text-tiny text-default-400 text-center">
          デッキコードを登録すると
          <br />
          対戦記録やカード構成を記録できます
        </div>
      </button>
    );
  }

  // デッキ画像を主役に上へ置き、その下にデッキコードを並べる。
  // 画像を別所（ギャラリー表示のヒーロー画像）で見せている場合は hideImage で省く。
  // このカードは親の onClick（記録詳細の使用デッキ編集モーダル、デッキ一覧の
  // デッキ詳細モーダル）に包まれて置かれることが多い。画像タップは拡大、
  // コード欄タップはコピーと役割が決まっているため、ここで伝播を止める。
  return (
    <div className="flex w-full flex-col gap-2.5" onClick={(e) => e.stopPropagation()}>
      {!hideImage && <ZoomableDeckImage code={deckcode.code} />}

      {!hideCode && <CopyableDeckCode code={deckcode.code} />}
    </div>
  );
}

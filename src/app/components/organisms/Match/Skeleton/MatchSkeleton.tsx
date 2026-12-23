"use client";

import { Card, CardBody } from "@heroui/react";
import { Skeleton } from "@heroui/react";

import DeckSpritesSkeleton from "@app/components/molecules/Skeleton/DeckSpritesSkeleton";

type Props = {
  enableCreateMatchModalButton: boolean;
  // 並び替えボタン(左のガター)を表示するか。実態(編集可能な詳細ページ)に合わせる。
  enableUpdateMatchModalButton?: boolean;
  // ボードのパネル内に置く場合は true。外側のカード枠を外す。
  flat?: boolean;
  /*
   * 対戦の件数。分かっているときだけ渡し、行の数を実体に合わせる。
   * 0件は渡さないときと同じ3行にする(実体の空状態が、3行の骨格と同じ高さを取るため)。
   */
  matchCount?: number;
};

const DEFAULT_ROWS = 3;

/*
 * 骨格パネルの高さ(px)。実体が0件のとき(Matches の空状態)にも同じ高さを下限として当て、
 * 「取得中の骨格 → 対戦0件」の差し替えでカードが跳ねないようにする。
 *
 * 内訳(いずれも下の Rows / content と同じ値):
 *   CardBody の py-0.5 ........ 4px
 *   対戦行 ................... (行の高さ ＋ 行間 my-0.5 の 4px) × 3行
 *                              行の高さは編集可(並び替えガターあり)62px / 不可 48px
 *   「対戦結果を追加する」..... gap-1.5 の 6px ＋ (pt-1 ＋ h-10 ＋ pb-1) の 48px
 *
 * 行の高さは Tailwind のクラス(h-[62px] / h-12)にも直接書いてある。動的なクラス名は
 * 生成されないため一本化できないので、変えるときは両方を直すこと。
 * 値はヒーロー内に置く flat 表示のもの(現在の呼び出しはすべて flat)。
 */
export function matchPanelHeight(rowsEditable: boolean, withAddButton: boolean): number {
  const rowHeight = rowsEditable ? 62 : 48;
  return 4 + (rowHeight + 4) * DEFAULT_ROWS + (withAddButton ? 6 + 48 : 0);
}

// 対戦行の骨格。実態(Matches)の1行に合わせて
// 「並び替えガター(編集時)＋W/Lバッジ＋相手スプライト2枚＋相手のデッキ名/チップ2行」を並べる。
function Rows({
  enableUpdateMatchModalButton,
  count,
}: {
  enableUpdateMatchModalButton: boolean;
  count: number;
}) {
  return (
    <div className="flex w-full flex-col">
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          // 実態の対戦行は HeroUI Button(高さ固定)に py-6 を付けており、行の高さは
          // padding 基準の約48px(=h-12)で決まる(中身はその箱にほぼ収まる)。
          // 素の div に py-6 を付けると中身の高さが加算されて実態の倍近くになるため、
          // ここは固定高さで実態の行高さに合わせる。
          // 編集可能(詳細ページ)では左に並び替えガター(上下ボタン)が入り実態の行が
          // 高くなるため、その場合は実測どおり 62px に広げる(h-16 の 64px では2px高い)。
          // 行間は実態と同じく my-0.5(上下2pxずつ=行間4px)で取る。実態は区切り線をやめて
          // 余白で粒を分けているので、ここでも線は引かない。
          className={`my-0.5 flex w-full items-center gap-1.5 pl-1.5 pr-0.5 ${
            enableUpdateMatchModalButton ? "h-[62px]" : "h-12"
          }`}
        >
          {/* 並び替えボタンのガター(編集可能なときのみ) */}
          {enableUpdateMatchModalButton && (
            <div className="flex w-8 shrink-0 flex-col items-start gap-1.5 pl-1.5">
              <Skeleton className="h-6 w-6 rounded-md" />
              <Skeleton className="h-6 w-6 rounded-md" />
            </div>
          )}
          {/* W/Lバッジ(BO1と同じ h-9 w-9) */}
          <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
          {/* 相手のスプライト2枚(実態は gap-0 で隣接)＋デッキ名/チップを1つのフレックスに収める */}
          <div className="flex flex-1 items-center gap-1.5 min-w-0">
            <div className="ml-1.5 shrink-0">
              <DeckSpritesSkeleton size={44} />
            </div>
            {/* 相手のデッキ名＋チップ(先攻/後攻・サイド差など)の2行 */}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Skeleton className="h-5 w-32 max-w-full rounded-md" />
              <div className="flex gap-1">
                <Skeleton className="h-4 w-10 rounded-sm" />
                <Skeleton className="h-4 w-12 rounded-sm" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function MatchSkeleton({
  enableCreateMatchModalButton,
  enableUpdateMatchModalButton = false,
  flat = false,
  matchCount,
}: Props) {
  const content = (
    // 実体は CardBody(px-0 py-0.5)の内側に表がある。この 4px が無いとパネルが低くなる
    <div className="flex w-full flex-col gap-1.5 py-0.5">
      {/* 対戦行。実態は Table の wrapper(px-1 py-1) で内側に余白があるため合わせる */}
      <div className="px-1 py-0">
        <Rows
          enableUpdateMatchModalButton={enableUpdateMatchModalButton}
          count={matchCount || DEFAULT_ROWS}
        />
      </div>
      {/* 「対戦結果を追加する」ボタン。実態は横幅いっぱい・h-10・pill 型で
          px-1 pb-3 の余白を持つ(CreateMatchModalButton + Matches のラッパー) */}
      {enableCreateMatchModalButton && (
        <div className="px-1 pt-1 pb-1">
          <Skeleton className="h-10 w-full rounded-full" />
        </div>
      )}
    </div>
  );

  if (flat) return content;

  return (
    <div>
      <Card>
        <CardBody className="w-full px-1 py-1">{content}</CardBody>
      </Card>
    </div>
  );
}

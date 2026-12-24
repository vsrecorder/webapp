import { Skeleton } from "@heroui/react";

import { TOP_CHROME } from "@app/utils/headerBar";

type Props = {
  // 表示するタブ数（実ページのタブ数に合わせる）。labels を渡すときは要らない。
  count?: number;
  /*
   * タブの文字と、選択中のタブの位置。渡すと棒ではなく実物と同じ見た目を描く。
   * タブの文字はデータに依存しないので、棒に化けて戻るちらつきを無くせる。
   * HeroUI の Tabs をそのまま置かないのは、選択中の白い背景の位置をブラウザで測るため
   * (サーバ描画の骨格はハイドレーションされず、背景が出ないままになる)。
   */
  labels?: readonly string[];
  selectedIndex?: number;
  // 固定配置用のクラス。各ページの Tabs と同じ位置・同じ背景に載せるため呼び出し側から渡す
  // （通常は utils/headerBar.ts の HEADER_BAR_TOP と HEADER_BAR_X）。実体側が背景や余白を
  // 持つ場合はそれも含める（食い違うと骨格から実体へ切り替わった瞬間にタブが跳ねる）。
  positionClassName: string;
  /*
   * タブの入れ物（HeroUI の tabList）に載せるクラス。既定は HeroUI の既定背景。
   * 実体が classNames.tabList で別の背景を使う画面は、その背景を渡して骨格と揃える。
   */
  barClassName?: string;
};

/*
 * ページ上部に fixed 配置されるタブバー（HeroUI Tabs）のローディングスケルトン。
 * タブ自体はデータに依存せずハイドレーション後すぐ実体に差し替わるため、
 * ここでは実体の Tabs と同じ位置・高さの「枠」だけをニュートラル色で用意し、
 * サーバレンダリング待ちの間に画面が固まって見えるのを防ぐ。
 *
 * 寸法は HeroUI Tabs(size="md")のテーマに合わせている。この部品を使う画面
 * (記録一覧・記録作成・シティリーグ結果)はすべて size="md" で、タブの高さは
 * classNames でも h-8 に揃えられている。
 *
 * デッキ一覧・みんなの公開デッキは骨格をやめ、loading.tsx でも実体の
 * DeckSegmentedControl をそのまま描いている(タブがグレーの棒に化けて戻る
 * ちらつきを無くすため。理由はそちらのコメント)。同じ手はここを使う画面にも使える。
 *
 *   tabList → p-1 gap-2 rounded-medium   タブの入れ物
 *   tab     → h-8 rounded-small(8px)     タブ1つ
 *
 * ここが実体とずれると、骨格から実体へ切り替わった瞬間にタブの隙間や角が変わって見える。
 */
export default function FixedTabBarSkeleton({
  count = 0,
  labels,
  selectedIndex = 0,
  positionClassName,
  barClassName = "bg-default-100",
}: Props) {
  return (
    // 文字が入りきらない幅では、実体(横にスクロールする)と同じく枠の端で切る
    <div className={`fixed z-50 ${TOP_CHROME} pl-1 pr-1 ${positionClassName}`}>
      <div className={`flex w-full gap-2 overflow-hidden rounded-medium p-1 ${barClassName}`}>
        {labels
          ? // クラスは HeroUI の tabs(solid / default / md)のテーマに合わせる。w-full は、文字の長さで
            // 幅が変わる縮み方まで実物とそろえるため
            labels.map((label, i) => (
              <div
                key={label}
                className={`flex h-8 w-full items-center justify-center rounded-small px-3 text-small font-bold whitespace-nowrap ${
                  i === selectedIndex
                    ? "bg-background text-default-foreground shadow-small dark:bg-default"
                    : "text-default-500"
                }`}
              >
                {label}
              </div>
            ))
          : Array.from({ length: count }).map((_, i) => (
              <Skeleton key={i} className="h-8 flex-1 rounded-small" />
            ))}
      </div>
    </div>
  );
}

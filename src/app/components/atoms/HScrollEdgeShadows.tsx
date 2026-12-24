/*
 * 横スクロールする箱の左右の端に重ねる影。その側に隠れた中身があるときだけ出し、
 * 「まだ続きがある(横に送れる)」ことを見た目で伝える。
 *
 * スクロールする箱の中に置くと中身と一緒に流れてしまうので、箱を包む relative な要素の中に、
 * 箱と並べて置く。隠れた中身があるかどうかは useHorizontalScrollEdges で測る。
 *
 * 色・フェード・出入りの速さは、バージョン比較(DeckVersionStats)・環境の推移
 * (WeeklyDeckUsageTrendPanel)・バージョンのボタン列(HScrollRow の edgeShadows)で共通。
 * カード構成のタブ(DeckCardDetailRow)だけは、HeroUI の Tabs の中に要素を足せないので
 * 同じ見た目を疑似要素で持っている。ここを変えたら、そちらも合わせること。
 */

const SHADOW_BASE =
  "pointer-events-none absolute inset-y-0 from-black/25 via-black/8 to-transparent " +
  "transition-opacity duration-200 dark:from-black/75 dark:via-black/30";

// Tailwind はクラス名を静的な文字列としてしか拾えないため、出し分けは完全なクラス名で書く
const WIDTH_CLASS = { md: "w-8", lg: "w-10" } as const;

type Props = {
  // 左・右に隠れた中身があるか
  left: boolean;
  right: boolean;
  // 影の幅。既定は md(2rem)
  size?: keyof typeof WIDTH_CLASS;
  // 角を丸めた箱(rounded-lg)に重ねるとき、影の外側の角も同じ丸みにする
  rounded?: boolean;
};

export default function HScrollEdgeShadows({ left, right, size = "md", rounded = false }: Props) {
  return (
    <>
      <div
        aria-hidden
        data-edge-shadow="left"
        className={`${SHADOW_BASE} left-0 bg-linear-to-r ${WIDTH_CLASS[size]} ${
          rounded ? "rounded-l-lg" : ""
        } ${left ? "opacity-100" : "opacity-0"}`}
      />
      <div
        aria-hidden
        data-edge-shadow="right"
        className={`${SHADOW_BASE} right-0 bg-linear-to-l ${WIDTH_CLASS[size]} ${
          rounded ? "rounded-r-lg" : ""
        } ${right ? "opacity-100" : "opacity-0"}`}
      />
    </>
  );
}

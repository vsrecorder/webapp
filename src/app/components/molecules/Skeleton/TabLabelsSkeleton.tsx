type Props = {
  labels: readonly string[];
  // 選択中のタブの位置
  selectedIndex?: number;
  // 実体(HeroUI Tabs)の size
  size?: "sm" | "md";
  // タブの入れ物(HeroUI の tabList)に載せる背景
  barClassName?: string;
};

// クラスは HeroUI の tabs(solid / default)のテーマに合わせる
const SIZE_CLASS = {
  sm: "h-7 text-tiny",
  md: "h-8 text-small",
};

/*
 * タブの文字が分かっているときの、タブ列(HeroUI Tabs)の骨格。実物と同じ見た目を描く。
 *
 * HeroUI の Tabs をそのまま置かないのは、選択中の白い背景の位置をブラウザで測るため
 * (サーバ描画の骨格はハイドレーションされず、背景が出ないままになる)。
 */
export default function TabLabelsSkeleton({
  labels,
  selectedIndex = 0,
  size = "md",
  barClassName = "bg-default-100",
}: Props) {
  return (
    // 文字が入りきらない幅では、実体(横にスクロールする)と同じく枠の端で切る
    <div className={`flex w-full gap-2 overflow-hidden rounded-medium p-1 ${barClassName}`}>
      {/* w-full は、文字の長さで幅が変わる縮み方まで実物とそろえるため */}
      {labels.map((label, i) => (
        <div
          key={label}
          className={`flex w-full items-center justify-center rounded-small px-3 font-bold whitespace-nowrap ${SIZE_CLASS[size]} ${
            i === selectedIndex
              ? "bg-background text-default-foreground shadow-small dark:bg-default"
              : "text-default-500"
          }`}
        >
          {label}
        </div>
      ))}
    </div>
  );
}

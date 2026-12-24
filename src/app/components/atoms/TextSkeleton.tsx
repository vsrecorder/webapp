/*
 * 文の骨格。本物の文を見えない形で敷き、行ごとに棒を重ねる。
 * 折り返しの行数は文の長さと画面の幅で決まるので、こうしないと実体と高さがそろわない。
 * 棒は背景色で塗らずに背景画像(単色のグラデーション)で描き、行より細くする。塗ると行の高さ
 * いっぱいになり、上下の行の棒がつながって見える。
 */
export default function TextSkeleton({ children }: { children: string }) {
  return (
    <span className="animate-pulse bg-linear-to-r from-default-200 to-default-200 bg-[length:100%_0.75em] bg-left bg-no-repeat box-decoration-clone">
      <span className="invisible">{children}</span>
    </span>
  );
}

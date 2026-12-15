/*
 * 読み込み中に、文字の代わりに置く棒。
 *
 * 実物と同じ要素(同じ文字サイズ・行の高さのクラス)の中に、文字の代わりとして置いて使う。
 * 行の高さは包んでいる要素の文字で決まるので、届いた実物と同じ高さになり、差し替わっても
 * 下がずれない。高さを px で決め打ちした枠だと、端末の文字サイズ設定で実物とずれる。
 * 棒は行の高さを押し広げないよう、文字より低くしておく(className で幅と高さを渡す)。
 */
export default function PulseBar({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block animate-pulse rounded-full bg-default-200 align-middle ${className}`}
    />
  );
}

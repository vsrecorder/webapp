/*
 * 大会カードの右上に置くシティリーグのロゴ。実体(CityleagueResult)と骨格で共有する。
 *
 * HeroUI の Image は使わない。読み終わるまで自前の骨格で覆うので、骨格でロゴを見せていても、
 * 実体に切り替わった瞬間にグレーの四角へ戻ってちらつく。素の <img> ならキャッシュからすぐ出る。
 */
export default function CityleagueLogo({ alt }: { alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      src="https://xx8nnpgt.user.webaccel.jp/images/icons/city.png"
      width={36}
      height={36}
      className="h-9 w-9 object-contain"
    />
  );
}

import { splitAtBreakPoints } from "@app/utils/titleBreak";

/*
 * 見出しの1行目「『環境名』環境の」。環境名が長いと1行に収まらない(26件中5件)。
 *   - 「環境の」は改行しないまとまりにする(「…環 / 境の」と語の途中で切れないように)
 *   - 「スカーレットex/バイオレットex」「スタートデッキ100 バトルコレクション」のように
 *     「/」や空白を含む名前はその後ろで改行し、各部分の途中では切らない
 *     (「サイバージャッ / ジ』」「コレクシ / ョン』」のようにならないように)
 */
export default function EnvironmentTitleLine({ title }: { title: string }) {
  // 改行してよい所(「/」の後ろ・空白)で区切る(区切り方は splitAtBreakPoints)。
  // 区切りの無い名前はまとまりにしない(1行に収まらないとはみ出してしまうため、幅に任せる)
  const segments = splitAtBreakPoints(title);
  const hasBreakPoints = segments.length > 1;

  return (
    <>
      『
      {segments.map((segment, index) =>
        typeof segment === "string" ? (
          segment
        ) : (
          <span key={index} className={hasBreakPoints ? "whitespace-nowrap" : undefined}>
            {segment.text}
          </span>
        ),
      )}
      』<span className="whitespace-nowrap">環境の</span>
    </>
  );
}

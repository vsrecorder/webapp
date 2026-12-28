import { LuExternalLink, LuFlaskConical } from "react-icons/lu";

/*
 * 開催日・環境のページの末尾に置く、バトラボ(姉妹サービス)の同じ日・同じ環境のページへのリンク。
 *
 * バトレコは結果そのもの(誰がどのデッキで入賞したか)を載せ、デッキ種類の内訳やシェアの集計は
 * バトラボにある。同じ集計をこちらに作らず、対応するページへ送る。
 * 形は開催月へのリンク(CityleagueMonthLink)と同じ行。別タブで開くのは、見ていた結果をこちらに
 * 残すため。同じ運営のサイトなのでリファラは渡す(向こうで流入元が分かる)。
 */
export default function CityleagueLabLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="flex items-center justify-between gap-2 rounded-2xl border border-default-100 bg-content1 px-3 py-3 hover:bg-default-50"
    >
      <span className="flex min-w-0 items-center gap-2 font-bold text-small">
        <LuFlaskConical className="shrink-0 text-primary" />
        {/* 環境名は長いことがある。入りきらないぶんは折り返す(行き先の名前を切らない) */}
        <span className="min-w-0">{label}</span>
      </span>
      <LuExternalLink className="shrink-0 text-default-300" />
    </a>
  );
}

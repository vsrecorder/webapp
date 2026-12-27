import Link from "next/link";

import CitationCopyButton from "@app/components/organisms/Citation/CitationCopyButton";

import { CITATION_PAGE_TITLE, CITATION_PATH, citationText, citationUrl } from "@app/utils/citation";

type Props = {
  // そのページのパス(例: "/cityleague_results/dates/2026-11-14")
  path: string;
  // そのページの題名(見出しと同じ 1 行)
  title: string;
  // 計測に使う、ページの種類の名前(例: cityleague_date)
  placement: string;
};

/*
 * 「このページを引用するとき」の案内。出典の一行(コピーできる)と、利用条件のページへのリンク。
 *
 * ページのいちばん下に置く(本文の邪魔をしない。読み込み中の形には置かないので、上に置くと
 * 実体に差し替わるときに下がずれる)。URL は公開ドメインで組み立てる(サーバで描くので、
 * HTML にも同じ文が載る)。
 */
export default function CitationNote({ path, title, placement }: Props) {
  const text = citationText({ title, url: citationUrl(path) });

  return (
    <aside
      aria-label="このページの引用について"
      className="flex flex-col gap-1.5 rounded-xl border border-default-200 bg-content1 px-3 py-2.5"
    >
      {/* ボタンは見出しの行の右に置く。出典の文の横に置くと、幅の狭い端末で文の列が細くなり 6 行に折れる */}
      <div className="flex items-center justify-between gap-2">
        <p className="text-tiny font-bold text-default-700">このページの引用</p>
        <CitationCopyButton text={text} placement={placement} />
      </div>
      <p className="text-tiny leading-relaxed text-default-500">
        記事や動画で引用するときは、出典を書いていただければ連絡は要りません（
        <Link href={CITATION_PATH} className="text-primary hover:underline">
          {CITATION_PAGE_TITLE}
        </Link>
        ）。
      </p>
      {/* URL は語の区切りが無いので、どこででも折り返す。タップで全体を選べるようにしておく */}
      <p className="select-all break-all rounded-lg bg-default-100 px-2.5 py-1.5 text-tiny leading-snug text-default-700">
        {text}
      </p>
    </aside>
  );
}

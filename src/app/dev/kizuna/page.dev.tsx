import type { Metadata } from "next";
import { notFound } from "next/navigation";

import KizunaExportBrowser from "@app/dev/kizuna/KizunaExportBrowser";
import { loadKizunaExport } from "@app/dev/kizuna/loadKizunaExport";

/*
 * 作業機専用のきずな一覧（/dev/kizuna）。
 *
 * ファイル名が page.dev.tsx なのは、開発サーバ（next dev）でだけページとして扱わせるため
 * （next.config.ts の pageExtensions）。本番のビルドではこのファイルはページにならず、
 * /dev/kizuna というURL自体が存在しない。本番に管理者用のページを設けない方針のため。
 * 念のため、開発サーバ以外で読み込まれても 404 にする。
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "きずな一覧（作業機専用）",
  robots: { index: false, follow: false },
};

export default async function DevKizunaPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const result = await loadKizunaExport();
  if (!result.ok) {
    return (
      <div className="flex flex-col gap-2 px-3 py-6">
        <h1 className="font-bold text-large">きずな一覧（作業機専用）</h1>
        <p className="text-small text-danger">{result.reason}</p>
        <p className="text-tiny text-default-500">
          書き出しは core-apiserver の cmd/export-kizuna で行います（使い方はその main.go の冒頭）。
        </p>
      </div>
    );
  }

  return <KizunaExportBrowser data={result.data} />;
}

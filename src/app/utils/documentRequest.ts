import { headers } from "next/headers";

/*
 * ブラウザがページごと開くとき(URL から直接・再読み込み)の要求か。
 *
 * 骨格の手がかりをサーバで取るかどうかを分けるのに使う。画面の中の移動や先読みで取ると、
 * 押してから骨格が出るまでが遅くなる。
 *
 * 今のブラウザは Sec-Fetch-Dest で見分ける。送らない古いブラウザ(iOS Safari 16.4 より前など)は
 * Accept で見分ける: ページを開くときは text/html を挙げ、画面の中の移動と先読み(fetch)は挙げない。
 * Next が付ける RSC のヘッダーは headers() からは見えないので使えない。
 */
export async function isDocumentRequest(): Promise<boolean> {
  const requestHeaders = await headers();
  const dest = requestHeaders.get("sec-fetch-dest");
  if (dest !== null) return dest === "document";

  return (requestHeaders.get("accept") ?? "").includes("text/html");
}

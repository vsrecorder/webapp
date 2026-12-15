import { BadRequestError } from "@app/utils/upstream";

/*
 * リクエストの JSON ボディを読む。
 *
 * request.json() は壊れた JSON で SyntaxError を投げ、ルートハンドラの catch は
 * upstreamErrorResponse がそれを再スローするため 500 になっていた。情報は漏れないが、
 * ログイン済みの誰でも 5xx のアラートとログを量産できる。ここでは BadRequestError に
 * 変換して、同じ catch が 400 を返せるようにする。
 *
 * 各ルートはボディをそのまま JSON.stringify して上流へ渡す作りなので、オブジェクト以外
 * (null・数値・文字列)もここで弾く。項目ごとの検証は上流(core-apiserver)が行う。
 *
 * Content-Type が application/json でない要求も弾く。HTML のフォームは application/json を
 * 送れない(送れるのは text/plain など 3 種類)ので、よそのページに置いたフォームから
 * JSON に読める本文を送り込む手口を、ここで止められる(fetch で application/json を付けて
 * 別オリジンへ送ると、ブラウザが事前の問い合わせをして止める)。ログインの Cookie は
 * SameSite=Lax で、別サイトからの POST には付かないが、同じサイトの別ホスト
 * (*.vsrecorder.mobi)からの POST には付く。送信元そのものの検査は proxy.ts の
 * 「他サイトからの書き込み」にあり、こちらは Sec-Fetch-Site を送らない古いブラウザへの備え。
 * 画面からの呼び出しは、すべて application/json を付けている。
 */
export async function readJsonBody<T>(request: Request): Promise<T> {
  if (!isJsonContentType(request.headers.get("content-type"))) {
    throw new BadRequestError("content type must be application/json");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new BadRequestError("request body is not valid JSON");
  }

  if (body === null || typeof body !== "object") {
    throw new BadRequestError("request body must be a JSON object");
  }

  return body as T;
}

// "application/json" と "application/json; charset=utf-8" を通す(大文字小文字は区別しない)。
function isJsonContentType(contentType: string | null): boolean {
  return contentType?.split(";")[0].trim().toLowerCase() === "application/json";
}

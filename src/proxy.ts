import { NextResponse, type NextRequest } from "next/server";

import { NONCE_HEADER, generateNonce, pageCsp } from "@app/utils/csp";
import { hasSessionCookie } from "@app/utils/sessionCookie";
import { signInQuery } from "@app/utils/signInReturn";

// このファイルは4つの役目を持つ。
//
//   1. ログイン必須ページへの未認証アクセスを、描画に入る前に 307 で / へ返す
//      (/?next=<元のパスとクエリ> で返し、ログイン後に元のページへ戻す。utils/signInReturn)
//   2. UTM付きリンクからの着地で、流入元を first-party Cookie に保存する(施策0-4)
//   3. ページの応答に、要求ごとの nonce を載せた Content-Security-Policy を付ける
//   4. 他サイトのページから送られてきた、API への書き込みを断る
//
// Next.js 16 では middleware.ts が proxy.ts に改名された。1プロジェクトに1ファイルしか
// 置けないため、すべてをここに集約している(utm-attribution-plan.md §3.3 は middleware.ts を
// 新規に作る前提だが、このプロジェクトでは既存の proxy.ts に相乗りさせる)。

// ---------------------------------------------------------------------------
// 1. ログイン必須ページのガード
// ---------------------------------------------------------------------------
//
// 各ページは auth() の結果を見て redirect("/") を呼んでいるが、これらのルートには
// loading.tsx(Suspense 境界)があり、フォールバックを流し始めた時点で HTTP ヘッダが確定する。
// その後に呼ばれた redirect() はステータスを変えられず、200 + <meta http-equiv="refresh"> の
// 「ソフトリダイレクト」になる(2026-08-29 に本番で実測)。クローラにはサイト共通 title だけの
// 空ページに見え、GSC では「クロール済み - インデックス未登録」として積み上がっていた。
//
// ここではセッション Cookie の有無だけを見る。中身の検証はしない(JWT の検証は各ページの
// auth() が引き続き行う)。Cookie が無いのはクローラと未ログインの訪問者に共通で、
// 判定に I/O を伴わないため対象ルートの全リクエストに乗せても遅くならない。
//
// 判定は hasSessionCookie に寄せてある(loading.tsx のフォールバックでも同じ判定が要るため)。

// ログイン必須のルート。ページ側で auth() → redirectToSignIn しているものと同じ範囲。
// 以前は config.matcher でこの範囲だけを対象にしていたが、UTM の着地はトップページや
// /deck_meta など未ログインのページで起きるため、matcher は全ページに広げ、
// 「どこをガードするか」はこの配列で持つようにした。
// /shared_decks(みんなの公開デッキの提供の終了の案内)は、未ログインの人にも見せるので入れていない。
const PROTECTED_PATHS = ["/decks", "/records", "/users", "/calendar"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

// ---------------------------------------------------------------------------
// 2. 流入元の保存(施策0-4 / utm-attribution-plan.md)
// ---------------------------------------------------------------------------
//
// X アナリティクスは「クリック」までしか見えず、自社DBは「登録以降」しか見えない。
// この2つを繋ぐために、着地時点の utm_* を Cookie に置き、登録の瞬間に
// core-apiserver へ送って user_acquisitions に永続化する(送信は auth.ts)。
//
// クライアントJSの document.cookie ではなくサーバー発行にしているのは、Safari ITP が
// スクリプト発行 Cookie を7日で失効させるため。登録はリーチの数週間後に起きるので、
// 7日で消えると遅延コンバージョンをまるごと取りこぼす。
const ATTRIBUTION_COOKIE_NAME = "vsr_attr";

// 登録はリーチの数週間後に発生するため、窓は長めに取る(付録B)。30日では足りない。
const ATTRIBUTION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

// 列長。core-apiserver の user_acquisitions に合わせる。
const MAX_LENGTH = {
  source: 32,
  medium: 32,
  campaign: 64,
  content: 64,
  referrer: 255,
  path: 255,
} as const;

// utm_* はクエリ文字列であり、誰でも任意の値を付けられる。無検証で Cookie に入れると
// 表記ゆれやゴミ値がそのまま集計軸になるため、この文字集合の外は捨てる。
const UTM_VALUE_PATTERN = /^[a-z0-9_-]+$/;

// campaign の allowlist(未知の値を "(other)" に丸める処理)は、ここではなく
// core-apiserver の entity.NormalizeAcquisitionCampaign に置いている。
// 投稿タイプを増やすときにフロントとサーバの両方を直さずに済むよう、
// 「どの分類を認めるか」はサーバ側の1箇所に集約する。
function cleanUtmValue(value: string | null, maxLength: number): string | null {
  if (!value) {
    return null;
  }

  const cleaned = value.toLowerCase().slice(0, maxLength);

  return UTM_VALUE_PATTERN.test(cleaned) ? cleaned : null;
}

// 自サイトのホスト名。サイト内の遷移をリファラとして拾わないために使う。
//
// nextUrl.hostname だけでは足りない。本番はリバースプロキシの背後で動いており、
// Next.js が見るホストは内部のもの(localhost 等)になりうる一方、リファラには
// 公開ホスト名(vsrecorder.mobi)が入る。両方を自分のホストとして扱わないと、
// サイト内の遷移がすべて「外部からの流入」として記録されてしまう。
function ownHostnames(request: NextRequest): string[] {
  const headerHost = (
    request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  )
    ?.split(",")[0]
    ?.trim()
    .split(":")[0]
    .toLowerCase();

  return [request.nextUrl.hostname.toLowerCase(), headerHost].filter(
    (host): host is string => !!host,
  );
}

// リファラはホスト名だけを残す。パス以降には検索語などが含まれうるため保存しない。
// 自サイト内の遷移(= 流入元ではない)も落とす。
function externalReferrerHost(request: NextRequest): string | null {
  const referer = request.headers.get("referer");
  if (!referer) {
    return null;
  }

  let host: string;
  try {
    host = new URL(referer).hostname.toLowerCase();
  } catch {
    return null;
  }

  if (!host || host.length > MAX_LENGTH.referrer) {
    return null;
  }

  return ownHostnames(request).includes(host) ? null : host;
}

// 着地の情報を Cookie に焼く。既に Cookie があれば触らない(初回タッチ優先)。
// X がほぼ唯一のチャネルであり、知りたいのは「最初に連れてきた投稿」であるため、
// 最終タッチではなく初回タッチを採る(付録B)。
function saveAttribution(request: NextRequest, response: NextResponse): NextResponse {
  if (request.cookies.get(ATTRIBUTION_COOKIE_NAME)) {
    return response;
  }

  // ログイン済みの訪問者はこれ以上「新規登録」を発生させないため、記録しても使われない
  if (hasSessionCookie(request.cookies.getAll())) {
    return response;
  }

  const { searchParams } = request.nextUrl;
  const source = cleanUtmValue(searchParams.get("utm_source"), MAX_LENGTH.source);
  const referrer = externalReferrerHost(request);

  // UTM が無くてもリファラがあれば残す。リンクを踏まず後日直接来る人が多く、
  // UTM 単独では判明率が上がらないため、リファラ推定(サーバ側)の材料を確保しておく。
  if (!source && !referrer) {
    return response;
  }

  const attribution = {
    source,
    medium: cleanUtmValue(searchParams.get("utm_medium"), MAX_LENGTH.medium),
    campaign: cleanUtmValue(searchParams.get("utm_campaign"), MAX_LENGTH.campaign),
    content: cleanUtmValue(searchParams.get("utm_content"), MAX_LENGTH.content),
    referrer,
    landing_path: request.nextUrl.pathname.slice(0, MAX_LENGTH.path),
    landing_at: new Date().toISOString(),
  };

  // 値は NextResponse.cookies.set が encodeURIComponent して書き出す
  // (JSON は , ; " を含み、素のままでは Cookie 値として壊れるため)。
  // ここで自前にエンコードすると二重エンコードになり、読み手(auth.ts)の
  // decodeURIComponent 1回では JSON に戻らなくなる。
  response.cookies.set(
    ATTRIBUTION_COOKIE_NAME,
    JSON.stringify(attribution),
    {
      maxAge: ATTRIBUTION_MAX_AGE_SECONDS,
      // handleSignIn(クライアント)から読んで signIn() に載せるため httpOnly にできない。
      // 秘匿情報は入らず、値は上記で正規化済みなので読まれても実害はない。
      // 裏を返すとこの Cookie は改ざん可能であり、計測用途に限って使う。
      httpOnly: false,
      sameSite: "lax",
      secure: true,
      path: "/",
    },
  );

  return response;
}

// ---------------------------------------------------------------------------
// 4. 他サイトからの書き込みを断る
// ---------------------------------------------------------------------------
//
// API ルート(/api/*)の書き込みは、ログインの Cookie だけで本人と認めている。Cookie は
// SameSite=Lax なので、別サイト(cross-site)のページからの POST などには付かない。ただし
// 同じサイトの別ホスト(same-site。lab.vsrecorder.mobi など *.vsrecorder.mobi)のページからの
// 要求には付く。そのどれかにスクリプトを差し込まれると、ログイン中の利用者のブラウザに
// 記録の作成・削除やアクセスキーの発行をさせられる。
//
// ブラウザは、要求がどこのページから出たかを Sec-Fetch-Site で知らせる(ページのスクリプトからは
// 書き換えられない)。バトレコの画面は自分のオリジンの API しか呼ばないので、書き込みで
// この値が cross-site・same-site になることは無い。その2つのときだけ断る。
//
//   - same-origin(画面・サービスワーカーからの呼び出し)と none(利用者の操作)は通す
//   - ヘッダが無い要求(curl など、ブラウザ以外。Sec-Fetch-Site を送らない古いブラウザ)は通す。
//     ブラウザ以外は Cookie を勝手に持たないので、この手口の対象にならない。古いブラウザへの
//     備えは readJsonBody の Content-Type の検査
//   - 読み取り(GET・HEAD・OPTIONS)は通す。別オリジンのページは応答を読めない
//   - /api/auth/* は通す。Auth.js が自前の CSRF トークンで守っていて、外部の認証先から
//     戻ってくる要求を断らないため
//
// 断るときは 400 を返す。403 にしないのは、proxy の fail2ban が 403 を数えていて、よそのページが
// 利用者のブラウザに 403 を繰り返し出させると、その利用者の IP が締め出されるため。
//
// 新しい API ルートを足しても、ここを通るので検査の書き忘れが起きない。
const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const FOREIGN_SITES = new Set(["cross-site", "same-site"]);

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isForeignWrite(request: NextRequest): boolean {
  if (READ_ONLY_METHODS.has(request.method.toUpperCase())) {
    return false;
  }

  if (request.nextUrl.pathname.startsWith("/api/auth/")) {
    return false;
  }

  const site = request.headers.get("sec-fetch-site")?.trim().toLowerCase();

  return site !== undefined && FOREIGN_SITES.has(site);
}

export function proxy(request: NextRequest) {
  // API ルートは、下の matcher で「Sec-Fetch-Site が cross-site・same-site の要求」だけがここへ来る。
  // ページ用の処理(ログインのガード・流入元の保存・CSP)は掛けない。
  if (isApiPath(request.nextUrl.pathname)) {
    if (isForeignWrite(request)) {
      return NextResponse.json({ error: "cross-site request is not allowed" }, { status: 400 });
    }

    return NextResponse.next();
  }

  if (isProtectedPath(request.nextUrl.pathname) && !hasSessionCookie(request.cookies.getAll())) {
    // ページ側の redirectToSignIn と同じ行き先。ホストはリクエストのものをそのまま使う。
    // 元のクエリは next の中に入れて持ち越す。セッション Cookie は90日(auth.ts の SESSION_MAX_AGE_SECONDS)で消えるので、
    // しばらく来ていない人が push をタップするとここを通る。クエリを捨てると
    // タップ計測(?pd=)ごと失い、ログインし直してもトップに着いてしまう。
    const url = request.nextUrl.clone();
    url.search = signInQuery(request.nextUrl.pathname + request.nextUrl.search);
    url.pathname = "/";

    // リダイレクトでも Set-Cookie は届く。UTM付きリンクがログイン必須ページを
    // 指していた場合(例: /records/quick)に流入元を落とさないよう、ここでも記録する。
    return saveAttribution(request, NextResponse.redirect(url, 307));
  }

  return saveAttribution(request, nextWithCsp(request));
}

// ---------------------------------------------------------------------------
// 3. ページの Content-Security-Policy(nonce)
// ---------------------------------------------------------------------------
//
// 要求ごとに nonce を作り、CSP の script-src に載せる(方針は utils/csp.ts のコメント)。
//
// 同じ CSP を要求ヘッダと応答ヘッダの両方に置く。
//   - 要求ヘッダ: Next.js が描画のときに 'nonce-…' を読み取り、自分の出す <script> に付ける。
//     x-nonce は layout.tsx が読む(インラインスクリプト・Google アナリティクス・next-themes に渡す)。
//     利用者が送ってきた同名のヘッダは、ここで上書きされる
//   - 応答ヘッダ: ブラウザが従う
//
// next.config.ts の headers() も全経路に CSP(nonce 無し)を付けているが、ここで付けた応答ヘッダが
// 優先され、ページには 1 本だけ届く(本番ビルドで確認済み。2 本届くとブラウザは両方を満たす
// スクリプトしか動かさないので、nonce 付きのスクリプトまで止まる)。
function nextWithCsp(request: NextRequest): NextResponse {
  const nonce = generateNonce();
  const csp = pageCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // 全ページを対象にする(UTM の着地はトップページなど未ログインのページで起きる)。
  // API ルート・Next.js の内部アセット・ファイル(sw.js・アイコン・sitemap.xml など)は除く。
  //
  // 以前は「ドットを含むパス」をすべて除いていた。それだと /foo.php のような存在しないパスの
  // 404 ページ(HTML)がここを通らず、nonce の無い CSP でスクリプトが止まる。除くのは
  // ファイルの拡張子で終わるパスだけにする。
  //
  // API ルートは、他サイトのページから出た要求(Sec-Fetch-Site が cross-site・same-site)だけを
  // 対象にする(役目の4)。画面からの呼び出しは same-origin なので、ここを通らない(余計な処理が
  // 増えない)。ここの値は Next.js がビルド時に読むので、変数や関数にまとめられない。
  matcher: [
    "/((?!api|_next|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|txt|xml|js|json|map|css|webmanifest|woff|woff2)$).*)",
    { source: "/api/:path*", has: [{ type: "header", key: "sec-fetch-site", value: "cross-site" }] },
    { source: "/api/:path*", has: [{ type: "header", key: "sec-fetch-site", value: "same-site" }] },
  ],
};

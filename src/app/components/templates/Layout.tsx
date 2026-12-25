import dynamic from "next/dynamic";

import { auth } from "@app/auth";

import Providers from "@app/components/organisms/Layout/Providers";

import CityleagueResultHintPrefetcher from "@app/components/organisms/Cityleague/CityleagueResultHintPrefetcher";

import Header from "@app/components/organisms/Layout/Header";
import Navigation from "@app/components/organisms/Layout/Navigation";
import PwaBanners from "@app/components/molecules/PWA/PwaBanners";
import ServiceWorkerRegister from "@app/components/molecules/PWA/ServiceWorkerRegister";
import { isDevEnv } from "@app/utils/appIcon";

// dev ツールインジケーターをスマホでドラッグ可能にする回避策(開発時のみ)。
//
// 静的 import にすると、描画を条件分岐で止めてもクライアント参照が生成され、
// 本番のクライアントバンドルとルートごとの client-reference-manifest に載ってしまう。
// NODE_ENV はビルド時に定数化されるため、動的 import をこの形で書くと
// 本番では枝ごと消えてチャンク自体が生成されない。
const DevToolsDragFix =
  process.env.NODE_ENV !== "production"
    ? dynamic(() => import("@app/components/molecules/DevToolsDragFix"))
    : null;

export default async function TemplateLayout({
  children,
  nonce,
}: Readonly<{
  children: React.ReactNode;
  // CSP の nonce(ルートレイアウトが x-nonce ヘッダから読む)。Providers の next-themes へ渡す
  nonce?: string;
}>) {
  const session = await auth();
  // ホーム画面追加バナーはmanifest.tsのPWAアイコンと同じローカルファイルを使う
  const homeScreenIconUrl = isDevEnv() ? "/icon_dev-192x192.png" : "/icon-192x192.png";

  return (
    <Providers session={session} nonce={nonce}>
      <div className="flex">
        <Navigation />

        {/* min-w-0: 横方向flex内の子はデフォルトで内容量ぶんの最小幅を持つため、
            ページ内に横方向へはみ出すコンテンツ（横スクロールリストなど）があると
            この幅がページ全体を押し広げてレイアウトが崩れる。min-w-0で明示的に解除する */}
        {/* --sidebar-width: 固定バー(記録一覧・記録作成のタブなど。utils/headerBar.ts)が左端をサイドバーの幅に合わせるための変数。
            サイドバーはログイン時の PC 幅でしか出ないので、その条件でだけ 14rem(w-56)にする */}
        <div className={`flex flex-col flex-1 min-w-0 [--sidebar-width:0px] ${session ? "lg:pl-56 lg:[--sidebar-width:14rem]" : ""}`}>
          <Header />

          {/* 左右余白は画面が広がるほど増やす。かつて md(768px〜)だけ px-32(128px)にしていたが、
              各ページのコンテンツは lg 未満で max-w-2xl(672px)に制限されるため、
              768〜1023px では「余白128px + 上限672px」が二重にかかって実効幅が512〜578pxまで潰れ、
              それより狭い iPad mini(744px・余白8px→実効672px)を下回っていた
              (画面が広いほどコンテンツが狭くなる逆転)。md も lg と同じ px-12 に揃えて解消する。
              下余白(--page-bottom-space)は下部ナビの実寸から globals.css が決める。
              data-authed の有無と lg で値が変わるので、クラスではなく変数で持つ。
              フッターのあるページは、フッターがこの余白ぶん食い込んで面を下端まで伸ばす
              (ナビを浮かせてからは、ここが地のままだとナビの周りだけ背景色が覗く) */}
          <main
            data-authed={session ? "true" : undefined}
            className={`app-dot-bg flex-1 p-2 pt-14 lg:pt-28 min-h-svh w-full pb-[var(--page-bottom-space)] ${session ? "md:px-12 xl:px-20 2xl:px-32" : ""}`}
          >
            {children}
          </main>
        </div>
      </div>

      {/* 画面下部のバナー2枚(ホーム画面に追加 / Web Push の soft ask)。
          同じ位置に出るので、重ねずにどちらを出すかは PwaBanners が決める */}
      <PwaBanners iconUrl={homeScreenIconUrl} userId={session?.user.id ?? null} />
      <ServiceWorkerRegister />
      {/* 個別ページへのリンクに触れた時点で、その大会の骨格の手がかりを取りに行く */}
      <CityleagueResultHintPrefetcher />
      {DevToolsDragFix && <DevToolsDragFix />}
    </Providers>
  );
}

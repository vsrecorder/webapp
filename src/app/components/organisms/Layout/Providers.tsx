"use client";

import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";
import { HeroUIProvider } from "@heroui/react";
import { ToastProvider } from "@heroui/toast";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { UserAvatarProvider } from "@app/contexts/UserAvatarContext";
import SessionWatcher from "@app/components/organisms/Layout/SessionWatcher";
import DailyActivityBeacon from "@app/components/organisms/Layout/DailyActivityBeacon";
import PushClickTracker from "@app/components/organisms/Layout/PushClickTracker";
import VisualViewportOffsetSync from "@app/components/organisms/Layout/VisualViewportOffsetSync";
import ModalBackgroundScrollLock from "@app/components/organisms/Layout/ModalBackgroundScrollLock";
import CloseModalOnBack from "@app/components/organisms/Layout/CloseModalOnBack";
import ScrollResetOnNavigation from "@app/components/organisms/Layout/ScrollResetOnNavigation";
import UpdateOverlay from "@app/components/organisms/Layout/UpdateOverlay";
import ThemeChangeTransitionGuard from "@app/components/organisms/Layout/ThemeChangeTransitionGuard";

export default function Providers({
  children,
  session,
  nonce,
}: Readonly<{
  children: React.ReactNode;
  // ルートレイアウトが auth() で取得済みのセッション。下記の理由で必ず渡すこと。
  session: Session | null;
  // CSP の nonce。next-themes がテーマ初期化のインラインスクリプトに付ける(下記)
  nonce?: string;
}>) {
  return (
    // session: サーバで取得済みの値を渡して、初回の /api/auth/session 取得を無くす。
    // 渡さないと SessionProvider はマウント時に取得しにいくが、その際 next-auth の
    // getSession() は「毎回 new BroadcastChannel して postMessage する」実装のため
    // (react.js の getNewBroadcastChannel)、自分が張っているリスナ側の
    // チャンネルにも配信されてしまい、storage イベント扱いでもう1回取得が走る。
    // 結果、1回のページ表示につき /api/auth/session が2本出ていた(実測)。
    // 値を渡せば「初期セッションあり」と判定されてマウント時の取得自体が起きず、
    // 2本とも消える。status も loading を経ずに確定するのでちらつきも減る。
    // ルートレイアウトは auth() を呼ぶため元々リクエストごとの動的描画で、
    // ここで渡す値はクライアントが取りに行くのと同じ鮮度になる。
    // refetchInterval: 他端末での退会等によるセッション失効を
    // 画面を開いたままでも検知できるよう、5分ごとにセッションを再検証する。
    // これより短くしてもバックエンドへの疎通確認自体はauth.tsのUSER_CHECK_CACHE_MS(30分)
    // でキャッシュされるため、退会の反映が早くなるわけではない。
    // refetchWhenOffline: 未指定だとオフライン中もポーリングし続けて必ず失敗するため、
    // 明示的にfalseを指定してオフライン時は問い合わせないようにする。
    <SessionProvider session={session} refetchInterval={300} refetchWhenOffline={false}>
      <SessionWatcher />
      <DailyActivityBeacon />
      <PushClickTracker />
      <VisualViewportOffsetSync />
      <ModalBackgroundScrollLock />
      <CloseModalOnBack />
      <ScrollResetOnNavigation />
      {/* locale="ja-JP": DatePicker等の日付表示順を年/月/日にし、カレンダーを日本語化する */}
      <HeroUIProvider locale="ja-JP">
        {/* OS連動方式: classで.darkを付与し、既定では端末（OS）のライト/ダーク設定に
            自動追従する。手動トグルで切り替えた場合はその選択を保存して優先する。 */}
        {/* 切り替えの瞬間に全要素のトランジションを止めて一斉に切り替える処理は、next-themes の
            disableTransitionOnChange ではなく、下の ThemeChangeTransitionGuard が受け持つ。
            disableTransitionOnChange は、テーマが変わっていないページ表示のたびにもページ全体の
            スタイルを計算し直させ、読み込み直後の操作を遅らせていた(utils/themeTransitionGuard) */}
        {/* nonce: next-themes は、描画前に <html> へ .dark を付けるインラインスクリプトを出す。
            CSP の script-src は nonce の付いたスクリプトしか通さないので(utils/csp.ts)、
            渡さないとこのスクリプトが止められ、ダーク設定の人に最初の一瞬ライトの画面が出る */}
        <NextThemesProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          nonce={nonce}
        >
          <ThemeChangeTransitionGuard />
          <UserAvatarProvider>
            {/* ToastProviderはポータルせず、その場にトースト領域(z-100)を描画する。
                モーダル(z-50、body末尾へポータル)より前面に出すには、この領域が
                position:fixed な祖先のstacking contextに閉じ込められないことが必要。
                そのため useModalBackgroundScrollLock がモーダル表示中に固定する
                data-scroll-lock-root の外(兄弟)に置く。

                fixed z-[100] のラッパーは実機iOS(WebKit)対策。WebKitには
                「position:fixed要素が特定条件の祖先にビジュアル上クリップされて
                見えなくなる」未修正バグ(bugs.webkit.org/160953)があり、トースト自身
                (fixed)がfixedな祖先を持たないと、モーダル表示中(背面ロックで文書の
                流れが潰れている間)に実機iOSでトーストが描画されない。HeroUI公式も
                同じ回避策を採っている(heroui PR #5400)。ラッパーは中身が全て
                fixedのため0x0で、操作を遮ることはない */}
            <div className="fixed z-100">
              <ToastProvider placement={"top-center"} />
            </div>
            {/* モーダル表示中の背面スクロール対策(useModalBackgroundScrollLock)が
                position:fixed で固定する対象。トースト領域を含むアプリルート全体を
                固定すると、fixedが作るstacking contextにトーストのz-100が閉じ込められ
                モーダルの背後に描画されてしまうため、トースト領域を除いた
                ページ内容だけをこのラッパーで括って固定対象にする */}
            <div data-scroll-lock-root="">{children}</div>
            {/* アップデート中の覆い。トースト領域と同じ理由で、背面スクロール対策の
                固定対象(data-scroll-lock-root)の外に置く(中に入れるとモーダルの背後に回る) */}
            <UpdateOverlay />
          </UserAvatarProvider>
        </NextThemesProvider>
      </HeroUIProvider>
    </SessionProvider>
  );
}

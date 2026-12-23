import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@app/auth";

import TemplateHome from "@app/components/templates/Home";
import TemplateDashboard from "@app/components/templates/Dashboard";
import DashboardSkeleton from "@app/components/organisms/Dashboard/Skeleton/DashboardSkeleton";
import WithdrawnNotice from "@app/components/molecules/WithdrawnNotice";
import SignInRequiredPrompt from "@app/components/molecules/SignIn/SignInRequiredPrompt";

import { getAppIconUrl } from "@app/utils/appIcon";
import { serializeJsonLd } from "@app/utils/breadcrumb";
import { SITE_DESCRIPTION } from "@app/utils/siteMeta";
import {
  MY_GYM_SKELETON_COOKIE,
  parseMyGymSkeleton,
} from "@app/utils/myGymSkeleton";
import {
  DASHBOARD_LAYOUT_COOKIE,
  DEFAULT_DASHBOARD_LAYOUT,
  parseDashboardLayout,
} from "@app/utils/dashboardLayout";
import {
  EXCLUDE_DEFAULT_MATCHES_COOKIE,
  parseExcludeDefaultMatchesCookie,
} from "@app/utils/excludeDefaultMatches";
import { RECORDING_DISMISSED_COOKIE } from "@app/utils/recordingNow";
import { WINBACK_DISMISSED_COOKIE, isWinbackDismissed } from "@app/utils/winback";
import { NEXT_GYM_PROMPT_DISMISSED_COOKIE } from "@app/utils/nextGym";
import { STATS_VISIBLE_COOKIE, parseStatsVisibleCookie } from "@app/utils/statsVisible";
import { parseNextPath } from "@app/utils/signInReturn";

const description = SITE_DESCRIPTION;

// 非会員向けのランディングにのみ出力する構造化データ。
// 検索エンジンにサービスの実体（サイト・アプリ・運営者）を伝える。
// 評価やレビューは実データを持たないため、意図的に含めていない。
function buildJsonLd(domain: string | undefined) {
  const url = `https://${domain}`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        url,
        name: "バトレコ",
        description,
        inLanguage: "ja-JP",
        publisher: { "@id": `${url}/#organization` },
      },
      {
        "@type": "WebApplication",
        "@id": `${url}/#webapp`,
        url,
        name: "バトレコ",
        description,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web",
        inLanguage: "ja-JP",
        // ランディングで「完全無料・広告なし」を掲げているとおり、利用料は発生しない
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "JPY",
        },
        publisher: { "@id": `${url}/#organization` },
      },
      {
        "@type": "Organization",
        "@id": `${url}/#organization`,
        url,
        name: "バトレコ",
        logo: {
          "@type": "ImageObject",
          url: new URL(getAppIconUrl(), url).toString(),
        },
        sameAs: ["https://x.com/vsrecorder_mobi"],
      },
    ],
  };
}

type Props = {
  searchParams: Promise<{
    // 退会済みアカウントでサインインを試みた場合に /auth/error から転送されてくる
    notice?: string;
    // ログインが要るページから飛ばされてきたときの戻り先(utils/signInReturn)
    next?: string | string[];
  }>;
};

export default async function Home({ searchParams }: Props) {
  const [session, { notice, next }] = await Promise.all([auth(), searchParams]);
  const nextPath = parseNextPath(next);

  // スケルトンはこの分岐の内側に置く。ページ全体の loading.tsx にすると
  // セッションを見る前に表示が始まり、非会員のランディングでもダッシュボードの
  // スケルトンが一瞬映り込む。
  if (session) {
    // ログイン済みなのに戻り先が付いている(別のタブでログインした後に開き直したなど)。
    // ホームを描かずに、行こうとしていたページへそのまま進める
    if (nextPath) {
      redirect(nextPath);
    }

    // 骨格はこのユーザーのホームが前回描いた構成で出す。並べ替え・非表示の設定は
    // localStorage にあってサーバからは読めないため、実際に描いた並びを cookie 経由で受け取る
    // (DashboardSections が書く)。初回訪問など cookie が無ければ既定の並び。
    const store = await cookies();
    const storedLayout = parseDashboardLayout(store.get(DASHBOARD_LAYOUT_COOKIE)?.value);
    // 不戦勝・不戦敗を外すかも localStorage にあってサーバからは読めないため、
    // 同じ手で cookie から受け取る。渡さないと外している端末で最初の描画だけ
    // 既定(=外す)になり、トグルが一瞬有効に見えてから外れる
    const excludeDefaultMatches = parseExcludeDefaultMatchesCookie(
      store.get(EXCLUDE_DEFAULT_MATCHES_COOKIE)?.value,
    );
    // 戦績を伏せているかも同じ理由で cookie から受け取る。渡さないと伏せている端末で
    // 目のアイコンが一瞬「表示中」に見えてから伏せ字へ切り替わる
    const statsVisible = parseStatsVisibleCookie(store.get(STATS_VISIBLE_COOKIE)?.value);
    // 「記録中」カードを今日すでに閉じたか。こちらは localStorage を正とせず cookie だけで
    // 持つ(サーバで判定に混ぜないと、閉じたカードが初回描画で一瞬出てしまうため)
    const recordingDismissed = store.get(RECORDING_DISMISSED_COOKIE)?.value;
    // 「おかえり」カード(D-4)を7日以内に閉じたか。同じ理由で cookie だけで持つ(utils/winback)
    const winbackDismissed = isWinbackDismissed(store.get(WINBACK_DISMISSED_COOKIE)?.value);
    // 「次はどこで対戦する？」(SECOND_WEEK_PLAN.md 案A)を閉じた記録。同じ理由で cookie だけで持つ
    const nextGymPromptDismissed = store.get(NEXT_GYM_PROMPT_DISMISSED_COOKIE)?.value;
    // Myジムパネルの骨格が取る形。実体は中身で高さが3倍以上変わる(未登録 184px /
    // 予定0件 106px / 日付7本 354px)ので、前回描いた形を cookie から受け取る
    const myGymShape = parseMyGymSkeleton(store.get(MY_GYM_SKELETON_COOKIE)?.value);

    return (
      <Suspense
        fallback={
          <DashboardSkeleton
            layout={storedLayout ?? DEFAULT_DASHBOARD_LAYOUT}
            myGymShape={myGymShape ?? undefined}
          />
        }
      >
        {/* ダッシュボード側にも渡す。表示設定を読むまでの繋ぎに同じ構成の骨格を出すため */}
        <TemplateDashboard
          userId={session.user.id}
          storedLayout={storedLayout ?? undefined}
          excludeDefaultMatches={excludeDefaultMatches ?? undefined}
          statsVisible={statsVisible ?? undefined}
          recordingDismissed={recordingDismissed}
          winbackDismissed={winbackDismissed}
          nextGymPromptDismissed={nextGymPromptDismissed}
        />
      </Suspense>
    );
  }

  const jsonLd = buildJsonLd(process.env.VSRECORDER_DOMAIN);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      {notice === "withdrawn" && <WithdrawnNotice />}
      {nextPath && <SignInRequiredPrompt />}
      <TemplateHome />
    </>
  );
}

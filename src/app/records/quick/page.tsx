import type { Metadata } from "next";

import { auth } from "@app/auth";
import { redirect } from "next/navigation";

import TemplateQuickRecordCreate from "@app/components/templates/QuickRecordCreate";
import { isEnvReturnEnabled } from "@app/utils/featureFlags";
import { getQuickRecordDecks, hasAnyRecord } from "@app/utils/quickRecordServer";
import { redirectToSignIn } from "@app/utils/signInReturnServer";

type Props = {
  searchParams: Promise<{
    deck_id?: string;
    deck_code_id?: string;
    deck_name?: string;
    pd?: string;
  }>;
};

// タブ・履歴・アクセス解析で画面を見分けられるよう、題名だけ持たせる(サイト名はルートの template が付ける)
export const metadata: Metadata = {
  title: "クイック記録",
  // 本人の対戦記録を作る非公開ページ
  robots: {
    index: false,
    follow: false,
  },
};

// 施策A-3: 記録＋対戦を1画面で入力する簡素化フォームのページ。
// 施策A-2 クイックスタートからは deck_id / deck_code_id / deck_name を引き継いで
// 「使用デッキ選択済み」の状態で開く。
//
// このフォームは「最初の1件」専用。記録が1件でもあるユーザーが直接URLで開いた場合は
// 通常の記録作成(/records/create)へ送る（デッキコードのクイックスタートは記録の有無に
// 関わらずこのURLへ push するため、その経路もここで受けてリダイレクトされる）。
export default async function Page({ searchParams }: Props) {
  const session = await auth();
  if (!session) {
    redirectToSignIn("/records/quick", await searchParams);
  }

  // decks はリダイレクトしない場合にだけ必要だが、記録件数の判定を待ってから取りに行くと
  // 往復が直列になり、本来の対象である記録0件ユーザーの初回描画が遅くなる。
  // 先に走らせておき、リダイレクトする場合は待たずに捨てる。
  const decksPromise = getQuickRecordDecks(session.user.id).catch(() => null);

  const [{ deck_id, deck_code_id, deck_name, pd }, hasRecord] = await Promise.all([
    searchParams,
    hasAnyRecord(session.user.id).catch(() => null),
  ]);

  if (hasRecord) {
    // 使用デッキの引き継ぎは deck_id / deck_code_id のみ。
    // /records/create はこの2つを読んで使用デッキをプリセットし、deck_name は使わない。
    const params = new URLSearchParams();
    if (deck_id) params.set("deck_id", deck_id);
    if (deck_code_id) params.set("deck_code_id", deck_code_id);
    // push のタップ計測(PushClickTracker が ?pd= を読む)も引き継ぐ。
    // 落とすと、このページへリンクした push のタップが記録されない
    // (B-2 週末リマインドで 2026-10-20 まで全件が落ちていた)。
    if (pd) params.set("pd", pd);

    const query = params.toString();
    redirect(query ? `/records/create?${query}` : "/records/create");
  }

  const decks = await decksPromise;

  return (
    <TemplateQuickRecordCreate
      deckId={deck_id ?? ""}
      deckCodeId={deck_code_id ?? ""}
      deckName={deck_name ?? ""}
      initialDecks={decks ?? undefined}
      envReturnEnabled={isEnvReturnEnabled()}
    />
  );
}

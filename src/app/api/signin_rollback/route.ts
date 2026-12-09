import { NextRequest, NextResponse } from "next/server";

import { getAuth } from "firebase-admin/auth";

import { deleteFirebaseUserWithRetry, getFirebaseAdmin } from "@firebase/admin";

import { isProductionUpstreamFromNonProduction } from "@app/utils/productionWriteGuard";
import { upstreamOrigin } from "@app/utils/upstream";
import { checkUserExistence } from "@app/utils/userExistence";

/*
 * ログインに失敗したとき、そのログインで作られた Firebase の認証ユーザを取り消す。
 *
 * Firebase の認証ユーザは、Google などの認可が終わった時点(ポップアップの完了)で作られ、
 * DB(core-apiserver の users)への登録はその後の NextAuth のサインインで行う。間で止まると
 * 「Firebase にだけ居て DB に居ない」ユーザが残る(check-firebase-users の B:登録未完了)。
 *
 * 以前はこの取り消しをブラウザ側で行っていた(DB の不在を 1 秒おきに 3 回確かめてから
 * deleteUser)。2 秒あまりかかる処理を画面のプログラムが最後まで走らせる必要があり、
 * 途中でページを開き直されたり、iOS が裏のタブの処理を止めたりすると切れて消し残す。
 * 2026-12-09 に本番で実際に起きた(1 回目の確認だけで切れ、7 秒後にページが開き直された)。
 *
 * そこで、ブラウザは keepalive を付けてこの API を 1 回呼ぶだけにし、確認から削除までは
 * サーバで行う。keepalive の要求はページを離れても届き、届けばサーバの処理は最後まで走る。
 * あわせて、ログインに失敗した理由(reason)をここで記録する。ブラウザの中でしか分からず、
 * これまで原因を追えなかったため。
 *
 * 削除してよいのは次をすべて満たすときだけ:
 *   - ID トークンが本物で、失効していない(= 呼んだ本人のアカウントしか対象にできない)
 *   - そのアカウントが作られてから ROLLBACK_MAX_AGE_MS 以内(作りたてのアカウントに限る)
 *   - DB に居ないことを確認できた(checkUserExistence が absent)
 * DB に居るのに Firebase 側を消すと、Google ログインは次から別の UID になり、その人は
 * 自分の記録に二度と入れなくなる。確かめきれないときは消さない側に倒し、
 * 消し残しは core-apiserver の cmd/check-firebase-users の検知に任せる。
 */

// 作りたてと見なす上限。ログインの失敗から取り消しの要求までは通常数秒だが、ポップアップを
// 放置して打ち切った(5 分)あとに遅れて届いた結果も取り消すため、それより長く取る
const ROLLBACK_MAX_AGE_MS = 10 * 60 * 1000;

// ログに残す理由の上限。ブラウザから届く任意の文字列なので、長さと文字種を絞って記録する
const MAX_REASON_LENGTH = 200;

type RollbackRequest = {
  idToken?: unknown;
  reason?: unknown;
};

// 応答の result。ブラウザは結果を待たないので、調査とテストのためのもの
export type RollbackResult =
  | "deleted" // 取り消した
  | "already_deleted" // もう居なかった(サーバ側の authorize が先に消した場合など)
  | "kept_not_new" // 作りたてではないので消さない
  | "kept_exists" // DB に居たので消さない
  | "kept_unknown" // DB の状態を確かめられなかったので消さない
  | "delete_failed"; // 消そうとしたが失敗した

function sanitizeReason(reason: unknown): string {
  if (typeof reason !== "string" || reason === "") {
    return "(none)";
  }

  // 改行などの制御文字でログの行を偽装されないよう、空白に置き換える
  return reason.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, MAX_REASON_LENGTH);
}

function isUserNotFound(error: unknown): boolean {
  return (
    error instanceof Error && "code" in error && error.code === "auth/user-not-found"
  );
}

function respond(uid: string, reason: string, result: RollbackResult): NextResponse {
  console.warn(`Sign-in rollback: uid=${uid} result=${result} reason=${reason}`);
  return NextResponse.json({ result });
}

export async function POST(request: NextRequest) {
  // 本番以外のサーバが本番 API を上流にしているときは何もしない(auth.ts の authorize と同じ)。
  // 手元の開発用アカウントを本番 DB で確かめて「居ない」と判断し、消してしまわないため
  if (isProductionUpstreamFromNonProduction(upstreamOrigin())) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as RollbackRequest;
  const reason = sanitizeReason(body.reason);

  if (typeof body.idToken !== "string" || body.idToken === "") {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const firebaseAdmin = getFirebaseAdmin();

  let uid: string;
  try {
    const decoded = await getAuth(firebaseAdmin).verifyIdToken(body.idToken, true);
    uid = decoded.uid;
  } catch (error) {
    // 失効の確認で引くユーザがもう居ない。サーバ側の authorize が先に取り消した場合などで、
    // 目的の状態(Firebase に居ない)にはなっている
    if (isUserNotFound(error)) {
      console.warn(`Sign-in rollback: result=already_deleted reason=${reason}`);
      return NextResponse.json({ result: "already_deleted" satisfies RollbackResult });
    }

    console.error("Sign-in rollback: failed to verify ID token:", error, `reason=${reason}`);
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let createdAt: number;
  try {
    const user = await getAuth(firebaseAdmin).getUser(uid);
    createdAt = Date.parse(user.metadata.creationTime);
  } catch (error) {
    if (isUserNotFound(error)) {
      return respond(uid, reason, "already_deleted");
    }

    console.error("Sign-in rollback: failed to get firebase user:", uid, error);
    return respond(uid, reason, "kept_unknown");
  }

  // 作成日時が読めない場合も、作りたてと確かめられないので消さない
  if (!(Date.now() - createdAt <= ROLLBACK_MAX_AGE_MS)) {
    return respond(uid, reason, "kept_not_new");
  }

  const existence = await checkUserExistence(uid);

  if (existence === "exists") {
    // 登録の応答だけが届かなかったなど、実は DB に登録できていた
    return respond(uid, reason, "kept_exists");
  }

  if (existence === "unknown") {
    return respond(uid, reason, "kept_unknown");
  }

  if (!(await deleteFirebaseUserWithRetry(firebaseAdmin, uid))) {
    // 消し残しは core-apiserver の cmd/check-firebase-users で検出・回収する
    return respond(uid, reason, "delete_failed");
  }

  return respond(uid, reason, "deleted");
}

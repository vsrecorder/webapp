import { upstreamOrigin } from "@app/utils/upstream";

// DBにユーザが存在するかの再確認結果。
//   exists  … 存在する
//   absent  … 存在しないことが確認できた
//   unknown … 疎通できないなどで判断できなかった
export type UserExistence = "exists" | "absent" | "unknown";

// バックエンドのデプロイ中や一時的な障害などで偶発的に404が返るケースがあるため、
// 1回の404だけで不在と断定せず、間隔を空けて確認を繰り返す
const CHECK_COUNT = 3;
const CHECK_INTERVAL_MS = 1000;

// 1回あたりのタイムアウト（ミリ秒）。バックエンドがハングしても待ち続けないようにする
const CHECK_TIMEOUT_MS = 3000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Firebaseのユーザを削除してよいかを判断するため、DBの状態をもう一度確認する。
// ログイン処理(auth.ts の authorize)と、ログイン失敗時の取り消し(api/signin_rollback)が使う。
//
// 登録POSTが成功した直後に接続が切れた場合など、実際にはDBに登録できているのに
// エラー経路へ到達することがある。それを確認せずに削除すると
// 「DBには居るのにログインできない」という、より復旧が難しい状態を作ってしまう。
//
// 不可逆な削除の判断材料になるため、absent(不在の確定)は全ての確認が
// core-apiserver由来のJSON形式の404だった場合に限る。
// 疎通失敗や404以外の応答も1回で諦めず、途中で200が確認できればexistsとする。
// バックエンドの再起動などの一時的な断で即unknownに倒すと、
// 「実は登録に成功していた」ケースを救済(exists判定でサインイン継続)できないため、
// できる限りexists/absentまで確定させてからunknownに落とす。
export async function checkUserExistence(uid: string): Promise<UserExistence> {
  // 全attemptがJSON形式の404だったときだけtrueのまま残り、absentが確定する
  let sawOnlyBackendNotFound = true;

  for (let attempt = 1; attempt <= CHECK_COUNT; attempt++) {
    let ret: Response | undefined;

    try {
      ret = await fetch(upstreamOrigin() + `/api/v1beta/users/` + encodeURIComponent(uid), {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      });
    } catch (error) {
      console.error(
        `Failed to re-check user existence (attempt ${attempt}/${CHECK_COUNT}):`,
        uid,
        error,
      );
      sawOnlyBackendNotFound = false;
    }

    if (ret) {
      if (ret.status === 200) {
        return "exists";
      }

      // プロキシ層の障害時などにバックエンドを経由しない404(HTMLのエラーページ等)が
      // 返ることがあるため、core-apiserverが返すJSON形式の404であることも確認する。
      const isBackendNotFound =
        ret.status === 404 &&
        (ret.headers.get("content-type") ?? "").includes("application/json");

      if (!isBackendNotFound) {
        sawOnlyBackendNotFound = false;
      }
    }

    if (attempt < CHECK_COUNT) {
      await sleep(CHECK_INTERVAL_MS);
    }
  }

  return sawOnlyBackendNotFound ? "absent" : "unknown";
}

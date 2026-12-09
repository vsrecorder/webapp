import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NextRequest } from "next/server";

/*
 * ログイン失敗時の Firebase 認証ユーザの取り消し(POST /api/signin_rollback)。
 * 消してよいのは「本物のトークン・作りたて・DB に居ないと確認できた」ときだけで、
 * それ以外は消さない側に倒すことを確かめる。Firebase と DB の確認は差し替える。
 */

const verifyIdToken = vi.fn();
const getUser = vi.fn();
vi.mock("firebase-admin/auth", () => ({
  getAuth: () => ({ verifyIdToken, getUser }),
}));

const deleteFirebaseUserWithRetry = vi.fn();
vi.mock("@firebase/admin", () => ({
  getFirebaseAdmin: () => ({}),
  deleteFirebaseUserWithRetry: (...args: unknown[]) => deleteFirebaseUserWithRetry(...args),
}));

const checkUserExistence = vi.fn();
vi.mock("@app/utils/userExistence", () => ({
  checkUserExistence: (...args: unknown[]) => checkUserExistence(...args),
}));

const { POST } = await import("@app/api/signin_rollback/route");

const NOW = new Date("2026-12-09T12:25:12+09:00");

const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/signin_rollback", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    }),
  );

const firebaseError = (code: string) => Object.assign(new Error(code), { code });

// 作られてから ageMs 経ったユーザ
const userCreatedAgo = (ageMs: number) => ({
  metadata: { creationTime: new Date(NOW.getTime() - ageMs).toUTCString() },
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.stubEnv("VSRECORDER_DOMAIN", "vsrecorder.mobi");
  vi.stubEnv("VSRECORDER_UPSTREAM_ORIGIN", "");
  verifyIdToken.mockResolvedValue({ uid: "new-user" });
  getUser.mockResolvedValue(userCreatedAgo(30_000));
  checkUserExistence.mockResolvedValue("absent");
  deleteFirebaseUserWithRetry.mockResolvedValue(true);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("POST /api/signin_rollback", () => {
  it("作りたてで DB に居ないと確認できたユーザは消し、失敗の理由をログに残す", async () => {
    const res = await post({ idToken: "token", reason: "exception:FirebaseError:auth/network-request-failed" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: "deleted" });
    // 失効も確かめる(第 2 引数 true)
    expect(verifyIdToken).toHaveBeenCalledWith("token", true);
    expect(checkUserExistence).toHaveBeenCalledWith("new-user");
    expect(deleteFirebaseUserWithRetry).toHaveBeenCalledWith({}, "new-user");
    expect(console.warn).toHaveBeenCalledWith(
      "Sign-in rollback: uid=new-user result=deleted reason=exception:FirebaseError:auth/network-request-failed",
    );
  });

  it("DB に居たら消さない(登録の応答だけが届かなかった場合)", async () => {
    checkUserExistence.mockResolvedValue("exists");

    const res = await post({ idToken: "token", reason: "x" });

    expect(await res.json()).toEqual({ result: "kept_exists" });
    expect(deleteFirebaseUserWithRetry).not.toHaveBeenCalled();
  });

  it("DB の状態を確かめられなかったら消さない", async () => {
    checkUserExistence.mockResolvedValue("unknown");

    const res = await post({ idToken: "token", reason: "x" });

    expect(await res.json()).toEqual({ result: "kept_unknown" });
    expect(deleteFirebaseUserWithRetry).not.toHaveBeenCalled();
  });

  it("作られてから 10 分を過ぎたユーザは、DB を見るまでもなく消さない", async () => {
    getUser.mockResolvedValue(userCreatedAgo(10 * 60 * 1000 + 1000));

    const res = await post({ idToken: "token", reason: "x" });

    expect(await res.json()).toEqual({ result: "kept_not_new" });
    expect(checkUserExistence).not.toHaveBeenCalled();
    expect(deleteFirebaseUserWithRetry).not.toHaveBeenCalled();
  });

  it("作成日時が読めないユーザも、作りたてと確かめられないので消さない", async () => {
    getUser.mockResolvedValue({ metadata: { creationTime: "" } });

    const res = await post({ idToken: "token", reason: "x" });

    expect(await res.json()).toEqual({ result: "kept_not_new" });
    expect(deleteFirebaseUserWithRetry).not.toHaveBeenCalled();
  });

  it("サーバ側の authorize が先に消していたら(トークンの失効確認で居ない)何もしない", async () => {
    verifyIdToken.mockRejectedValue(firebaseError("auth/user-not-found"));

    const res = await post({ idToken: "token", reason: "signin:registration_failed" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: "already_deleted" });
    expect(deleteFirebaseUserWithRetry).not.toHaveBeenCalled();
  });

  it("トークンが偽物・失効済みなら 401 で、何も消さない", async () => {
    verifyIdToken.mockRejectedValue(firebaseError("auth/argument-error"));

    const res = await post({ idToken: "forged", reason: "x" });

    expect(res.status).toBe(401);
    expect(getUser).not.toHaveBeenCalled();
    expect(deleteFirebaseUserWithRetry).not.toHaveBeenCalled();
  });

  it("トークンが無い・ボディが壊れているなら 400", async () => {
    expect((await post({ reason: "x" })).status).toBe(400);
    expect((await post({ idToken: "", reason: "x" })).status).toBe(400);
    expect((await post("{broken")).status).toBe(400);
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it("消すのに失敗したら delete_failed を返す(消し残しは check-firebase-users が拾う)", async () => {
    deleteFirebaseUserWithRetry.mockResolvedValue(false);

    const res = await post({ idToken: "token", reason: "x" });

    expect(await res.json()).toEqual({ result: "delete_failed" });
  });

  it("理由は改行などの制御文字を空白にし、長さを切ってから記録する", async () => {
    await post({ idToken: "token", reason: "a\nforged log line" + "z".repeat(500) });

    const logged = vi.mocked(console.warn).mock.calls[0][0] as string;
    expect(logged).toContain("reason=a forged log line");
    expect(logged).not.toContain("\n");
    expect(logged.length).toBeLessThan(300);
  });

  it("本番以外のサーバが本番 API を上流にしているときは何もしない", async () => {
    vi.stubEnv("VSRECORDER_DOMAIN", "local.vsrecorder.mobi");
    vi.stubEnv("VSRECORDER_UPSTREAM_ORIGIN", "https://vsrecorder.mobi");

    const res = await post({ idToken: "token", reason: "x" });

    expect(res.status).toBe(503);
    expect(verifyIdToken).not.toHaveBeenCalled();
    expect(deleteFirebaseUserWithRetry).not.toHaveBeenCalled();
  });
});

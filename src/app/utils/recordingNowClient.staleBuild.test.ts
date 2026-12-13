// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * 反映(デプロイ)の前から開いていた画面は、ルーターのキャッシュを捨てるサーバーアクションを呼べない
 * (Next が 409 を返す)。その画面は先読みした古いホームを持ったままなので、次にリンクを押したときに
 * ページごと読み込み直す。仕掛けはモジュールに1つだけなので、テストごとにモジュールを読み込み直す。
 */

vi.mock("swr", () => ({ mutate: vi.fn() }));

const refreshClientRouterCache = vi.fn(() => Promise.resolve());
vi.mock("@app/actions/routerCache", () => ({
  refreshClientRouterCache: () => refreshClientRouterCache(),
}));

class StaleBuildActionError extends Error {}
vi.mock("next/navigation", () => ({
  unstable_isUnrecognizedActionError: (error: unknown) => error instanceof StaleBuildActionError,
}));

const assign = vi.fn();
// ルーター(Next の Link)の代わり。押下が届いたら数える
const routerClicks = vi.fn();

function clickLink(attrs: Record<string, string>, init: MouseEventInit = {}): MouseEvent {
  const a = document.createElement("a");
  for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
  a.addEventListener("click", (e) => {
    routerClicks();
    e.preventDefault();
  });
  document.body.appendChild(a);
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  a.dispatchEvent(event);
  return event;
}

async function failWith(error: Error) {
  vi.resetModules();
  refreshClientRouterCache.mockImplementationOnce(() => Promise.reject(error));
  const { refreshRecordingNow } = await import("@app/utils/recordingNowClient");
  refreshRecordingNow();
  await new Promise((r) => setTimeout(r, 0));
}

// 仕掛けられた聞き手。document に残るので、テストごとに外す(外さないと次のテストの押下まで止める)
const armed: Array<[string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined]> = [];
const addEventListener = document.addEventListener.bind(document);

beforeEach(() => {
  vi.spyOn(document, "addEventListener").mockImplementation((type, listener, options) => {
    armed.push([type, listener, options]);
    addEventListener(type, listener, options);
  });
  window.history.replaceState(null, "", "/records/r1");
  vi.stubGlobal("location", { ...window.location, origin: "http://localhost:3000", pathname: "/records/r1", search: "", assign });
});

afterEach(() => {
  for (const [type, listener, options] of armed.splice(0)) document.removeEventListener(type, listener, options);
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("refreshRecordingNow(古い版の画面)", () => {
  it("サーバーアクションが無いと言われたら、次に押したサイト内のリンクをページごと読み込む", async () => {
    await failWith(new StaleBuildActionError("Server Action was not found on the server"));

    const event = clickLink({ href: "http://localhost:3000/" });

    expect(assign).toHaveBeenCalledWith("http://localhost:3000/");
    // ルーターには渡さない(渡すと、先読みした古いホームがそのまま出る)
    expect(routerClicks).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it("新しいタブで開く押し方・外部のリンク・ページの中の移動は、そのままにする", async () => {
    await failWith(new StaleBuildActionError("Server Action was not found on the server"));

    clickLink({ href: "http://localhost:3000/" }, { metaKey: true });
    clickLink({ href: "http://localhost:3000/", target: "_blank" });
    clickLink({ href: "https://example.com/" });
    clickLink({ href: "http://localhost:3000/records/r1#matches" });

    expect(assign).not.toHaveBeenCalled();
    expect(routerClicks).toHaveBeenCalledTimes(4);
  });

  it("通信の失敗など、ほかの理由で呼べなかったときは何も仕掛けない", async () => {
    await failWith(new Error("offline"));

    clickLink({ href: "http://localhost:3000/" });

    expect(assign).not.toHaveBeenCalled();
    expect(routerClicks).toHaveBeenCalledTimes(1);
  });
});

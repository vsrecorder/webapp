// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import UpdateOverlay from "@app/components/organisms/Layout/UpdateOverlay";

import { holdPageReload } from "@app/utils/pageReloadHold";

/*
 * 覆いが復旧を確かめたあとの動き。読み込み直すと取り返しがつかない表示(発行直後のアクセスキー)が
 * 出ている間は、描き直し(router.refresh)も読み込み直しも見送ること。
 */

const routerRefresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: routerRefresh }) }));

const swrMutate = vi.hoisted(() => vi.fn());
vi.mock("swr", () => ({ mutate: swrMutate }));

const client = vi.hoisted(() => ({
  outage: { checking: false, webappRestarted: false } as { checking: boolean; webappRestarted: boolean } | null,
  checkUpstream: vi.fn<() => Promise<"ok" | "unavailable" | "unreachable" | "maintenance">>(),
  leaveUpstreamOutage: vi.fn(),
  setUpstreamOutageChecking: vi.fn<(checking: boolean) => void>(),
}));
vi.mock("@app/utils/upstreamOutageClient", () => ({
  checkUpstream: client.checkUpstream,
  getUpstreamOutageServerSnapshot: () => null,
  getUpstreamOutageSnapshot: () => client.outage,
  installUpstreamOutageWatch: () => {},
  leaveUpstreamOutage: client.leaveUpstreamOutage,
  setUpstreamOutageChecking: client.setUpstreamOutageChecking,
  subscribeUpstreamOutage: () => () => {},
}));

const checkNow = () => fireEvent.click(screen.getByRole("button", { name: "今すぐ確認" }));
// 確認が終わって「待ち」に戻ったか(読み込み直しへ進んだときは、戻らない)
const backToWaiting = () => client.setUpstreamOutageChecking.mock.calls.some(([checking]) => checking === false);

let release: (() => void) | null = null;

afterEach(() => {
  release?.();
  release = null;
  cleanup();
  vi.clearAllMocks();
  client.outage = { checking: false, webappRestarted: false };
});

describe("UpdateOverlay: 復旧したとき", () => {
  it("覆いを外し、サーバコンポーネントを描き直す", async () => {
    client.checkUpstream.mockResolvedValue("ok");
    render(<UpdateOverlay />);

    checkNow();

    await waitFor(() => expect(client.leaveUpstreamOutage).toHaveBeenCalledTimes(1));
    expect(routerRefresh).toHaveBeenCalledTimes(1);
    expect(swrMutate).toHaveBeenCalledTimes(1);
  });

  it("webapp が入れ替わっていたときは、描き直さない(これまでどおり)", async () => {
    client.outage = { checking: false, webappRestarted: true };
    client.checkUpstream.mockResolvedValue("ok");
    render(<UpdateOverlay />);

    checkNow();

    await waitFor(() => expect(client.leaveUpstreamOutage).toHaveBeenCalledTimes(1));
    expect(routerRefresh).not.toHaveBeenCalled();
  });

  it("読み込み直すと消える表示が出ている間は、覆いは外すが、描き直さない", async () => {
    release = holdPageReload();
    client.checkUpstream.mockResolvedValue("ok");
    render(<UpdateOverlay />);

    checkNow();

    await waitFor(() => expect(client.leaveUpstreamOutage).toHaveBeenCalledTimes(1));
    expect(routerRefresh).not.toHaveBeenCalled();
    // SWR の取り直しは、ページを作り直さないので続ける
    expect(swrMutate).toHaveBeenCalledTimes(1);
  });
});

describe("UpdateOverlay: 計画メンテナンスだと分かったとき", () => {
  it("読み込み直しへ進む(待ちには戻らない)", async () => {
    // jsdom は読み込み直しを実装していない(呼ぶとコンソールに出るだけ)ので、出力を止めておく
    vi.spyOn(console, "error").mockImplementation(() => {});
    client.checkUpstream.mockResolvedValue("maintenance");
    render(<UpdateOverlay />);

    checkNow();

    await waitFor(() => expect(client.checkUpstream).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(backToWaiting()).toBe(false);
    expect(client.leaveUpstreamOutage).not.toHaveBeenCalled();
  });

  it("読み込み直すと消える表示が出ている間は、読み込み直さずに待ち続ける", async () => {
    release = holdPageReload();
    client.checkUpstream.mockResolvedValue("maintenance");
    render(<UpdateOverlay />);

    checkNow();

    await waitFor(() => expect(backToWaiting()).toBe(true));
    // 覆いは出したまま(復旧はしていない)
    expect(client.leaveUpstreamOutage).not.toHaveBeenCalled();
    expect(routerRefresh).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toMatch(/秒後に確認します/);
  });
});

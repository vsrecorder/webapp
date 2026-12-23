// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";

import MatchMemoHint from "./MatchMemoHint";

function stubTokens(body: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, json: async () => body }) as Response),
  );
}

function renderHint() {
  return render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <MatchMemoHint />
    </SWRConfig>,
  );
}

const token = {
  id: "t1",
  name: "Claude",
  token_hint: "abcd",
  created_at: "2026-12-01T00:00:00+09:00",
  expires_at: "2027-03-01T00:00:00+09:00",
  expired: false,
  last_used_at: null,
};

describe("MatchMemoHint", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("キーが無ければ、連携の良さと設定の場所を出す", async () => {
    stubTokens({ enabled: true, limit: 5, api_tokens: [] });
    renderHint();
    expect(await screen.findByText(/AI エージェント連携を使うと/)).toBeTruthy();
    expect(screen.getByText(/トレーナー情報の「AI エージェント連携」から/)).toBeTruthy();
  });

  it("使えるキーがあれば、AI への聞き方の例を出す", async () => {
    stubTokens({ enabled: true, limit: 5, api_tokens: [token] });
    renderHint();
    expect(await screen.findByText(/苦手なデッキに負けたときのメモをまとめて/)).toBeTruthy();
    expect(screen.queryByText(/AI エージェント連携を使うと/)).toBeNull();
  });

  it("期限切れのキーだけなら、持っていない扱いにする", async () => {
    stubTokens({ enabled: true, limit: 5, api_tokens: [{ ...token, expired: true }] });
    renderHint();
    expect(await screen.findByText(/AI エージェント連携を使うと/)).toBeTruthy();
  });

  it("機能が止まっていれば AI の行は出さず、メモの良さだけを出す", async () => {
    stubTokens({ enabled: false, limit: 5, api_tokens: [] });
    renderHint();
    expect(screen.getByText(/メモを残すと/)).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/AI/)).toBeNull();
  });

  it("思っていた形でない応答や失敗では、AI の行を出さず落ちない", async () => {
    stubTokens({ unexpected: true });
    const { unmount } = renderHint();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText(/AI/)).toBeNull();
    unmount();

    stubTokens({}, false);
    renderHint();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText(/メモを残すと/)).toBeTruthy();
    expect(screen.queryByText(/AI/)).toBeNull();
  });
});

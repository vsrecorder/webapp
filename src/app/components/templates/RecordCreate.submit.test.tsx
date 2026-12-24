// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import TemplateRecordCreate from "@app/components/templates/RecordCreate";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/records/create",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }),
}));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));
// 記録を作ったあとのルーターのキャッシュ破棄(サーバーアクション)。ここでは呼ばれるだけでよい
vi.mock("@app/actions/routerCache", () => ({ refreshClientRouterCache: async () => {} }));

// 記録を作ったあとの後処理のひとつ。失敗させるテストだけ差し替える
const refreshKizuna = vi.fn();
vi.mock("@app/utils/kizunaClient", () => ({ refreshKizuna: () => refreshKizuna() }));

// jsdom は ResizeObserver / IntersectionObserver を持たない
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
} as unknown as typeof IntersectionObserver;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  push.mockReset();
  refreshKizuna.mockReset();
});

const json = { "content-type": "application/json" };
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: json });
const fail = () => ok({ message: "internal server error" }, 500);

const EVENT_ID = "01KZNTTDTF88D814T7GQHGYNE1";
const RECORD_ID = "01KZNTTDTF88D814T7GQHGYNR1";

type Call = { method: string; url: string; body: Record<string, unknown> | undefined };

/*
 * 画面が投げる要求を記録しながら、自由形式イベントと記録の作成の応答を決める。
 * failOnce に入れた段は、1回目だけ失敗させる。ほか(デッキ・候補など)は空で返す。
 */
function stubFetch(failOnce: ReadonlySet<"event" | "record"> = new Set()) {
  const calls: Call[] = [];
  const posts = (url: string) => calls.filter((c) => c.method === "POST" && c.url === url);

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const call: Call = {
        method: init?.method ?? "GET",
        url: String(url),
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      };
      calls.push(call);

      if (call.method === "POST") {
        const first = posts(call.url).length === 1;

        if (call.url === "/api/unofficial_events") {
          return failOnce.has("event") && first ? fail() : ok({ id: EVENT_ID }, 201);
        }
        if (call.url === "/api/records") {
          return failOnce.has("record") && first ? fail() : ok({ id: RECORD_ID }, 201);
        }
      }

      return new Response("[]", { headers: json });
    }),
  );

  return { posts };
}

const renderUnofficialTab = () =>
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <TemplateRecordCreate deck_id="" deck_code_id="" tab="unofficial" initial_decks={[]} />
    </SWRConfig>,
  );

const titleInput = () => screen.getByPlaceholderText("例）〇〇自主大会") as HTMLInputElement;
const createButton = () => screen.getByRole("button", { name: "記録を作成" });
const isDisabled = (el: HTMLElement) =>
  el.hasAttribute("disabled") || el.getAttribute("data-disabled") === "true";

/*
 * 記録作成ページの自由形式。保存は 自由形式イベント → 記録 の 2 回に分かれる。
 * 以前は記録の作成に失敗したあと押し直すたびにイベントを作り直していて、どの記録からも
 * 参照されないイベントが増えていた。また、記録ができたあとの後処理で例外が出ると
 * 「記録作成失敗」と出て押し直せ、同じ記録が二重にできた。
 */
describe("RecordCreate の自由形式の保存", () => {
  it("イベント名を入れると record_form_filled、作成を押すと record_form_submit を送る(フォームのどこで止まったかの計測)", async () => {
    localStorage.clear();
    const { posts } = stubFetch();
    renderUnofficialTab();

    const sent = () => posts("/api/users/activity").flatMap((c) => c.body?.categories as string[]);
    expect(sent()).not.toContain("record_form_filled");

    fireEvent.change(titleInput(), { target: { value: "自主大会" } });
    await waitFor(() => expect(sent()).toContain("record_form_filled"));
    expect(sent()).not.toContain("record_form_submit");

    fireEvent.click(createButton());
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/records/${RECORD_ID}`));
    expect(sent()).toContain("record_form_submit");
  });

  it("記録の作成に失敗したあとのやり直しでは、イベントを作り直さずに使い回す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { posts } = stubFetch(new Set(["record"]));
    renderUnofficialTab();

    fireEvent.change(titleInput(), { target: { value: "自主大会" } });
    fireEvent.click(createButton());

    await waitFor(() => expect(posts("/api/records")).toHaveLength(1));
    // 失敗の後始末が済むと、また押せる
    await waitFor(() => expect(isDisabled(createButton())).toBe(false));
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(createButton());

    await waitFor(() => expect(push).toHaveBeenCalledWith(`/records/${RECORD_ID}`));
    expect(posts("/api/unofficial_events")).toHaveLength(1);
    expect(posts("/api/records")).toHaveLength(2);
    expect(posts("/api/records")[1].body?.unofficial_event_id).toBe(EVENT_ID);
  });

  it("名前を変えてからやり直したときは、そのとおりのイベントを作る", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { posts } = stubFetch(new Set(["record"]));
    renderUnofficialTab();

    fireEvent.change(titleInput(), { target: { value: "自主大会" } });
    fireEvent.click(createButton());
    await waitFor(() => expect(isDisabled(createButton())).toBe(false));
    await waitFor(() => expect(posts("/api/records")).toHaveLength(1));

    fireEvent.change(titleInput(), { target: { value: "自主大会(秋)" } });
    fireEvent.click(createButton());

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(posts("/api/unofficial_events")).toHaveLength(2);
    expect(posts("/api/unofficial_events")[1].body?.title).toBe("自主大会(秋)");
  });

  it("記録ができたあとの後処理で例外が出ても、失敗とせず記録の画面へ進む", async () => {
    // 前に開いた記録一覧は0件。忘れないと、一覧に0件の形の骨格が出てしまう
    document.cookie = "recordListShape=e.e.e.e; path=/";
    vi.spyOn(console, "error").mockImplementation(() => {});
    refreshKizuna.mockImplementation(() => {
      throw new Error("後処理の失敗");
    });
    const { posts } = stubFetch();
    renderUnofficialTab();

    fireEvent.change(titleInput(), { target: { value: "自主大会" } });
    fireEvent.click(createButton());

    await waitFor(() => expect(push).toHaveBeenCalledWith(`/records/${RECORD_ID}`));
    expect(posts("/api/records")).toHaveLength(1);
    expect(screen.queryByText("記録作成失敗")).toBeNull();
    expect(document.cookie).toContain("recordListShape=-.-.-.-");
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import DeckCardDiff from "@app/components/organisms/Deck/DeckCardDiff";

/*
 * カード一覧の取得(/api/deckcards/{code}/list)を数える fetch スタブ。
 * lists にあるコードは その一覧を返し、failCodes にあるコードは 429 を返す。
 * カード一覧はモジュールの中で使い回すため、テストごとに別のコードを使う。
 */
function card(name: string, count = 1) {
  return {
    card_name: name,
    card_count: count,
    image_url: `https://img.example/${encodeURIComponent(name)}.png`,
    ability: "",
    attacks: [],
  };
}

function stubFetch(lists: Record<string, ReturnType<typeof card>[]>, failCodes = new Set<string>()) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const code = input.match(/^\/api\/deckcards\/([^/]+)\/list$/)?.[1];
      if (!code) throw new Error(`unexpected fetch: ${input}`);
      calls.push(code);
      if (failCodes.has(code)) {
        return new Response(JSON.stringify({ error: "too many requests" }), { status: 429 });
      }
      return new Response(JSON.stringify(lists[code] ?? []), { status: 200 });
    }),
  );
  return calls;
}

// 交差の通知を手で起こせる IntersectionObserver
type Observed = { el: Element; callback: IntersectionObserverCallback };
let observed: Observed[] = [];

function installIntersectionObserver() {
  observed = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe(el: Element) {
        observed.push({ el, callback: this.callback });
      }
      unobserve() {}
      disconnect() {
        observed = observed.filter((o) => o.callback !== this.callback);
      }
    },
  );
}

function showAll() {
  const targets = [...observed];
  act(() => {
    for (const { el, callback } of targets) {
      callback(
        [{ isIntersecting: true, target: el } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    }
  });
}

beforeEach(() => {
  // 先読みの画像は読み込ませない
  vi.stubGlobal(
    "Image",
    class {
      src = "";
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("DeckCardDiff", () => {
  it("追加・削除されたカードを出す", async () => {
    stubFetch({
      "new-1": [card("ピカチュウ", 2), card("ボール", 4)],
      "old-1": [card("ピカチュウ", 1), card("ボール", 4), card("エネルギー", 1)],
    });

    render(<DeckCardDiff current_code="new-1" previous_code="old-1" />);

    expect(await screen.findByText("ピカチュウ: 1")).toBeTruthy();
    expect(screen.getByText("エネルギー: 1")).toBeTruthy();
    expect(screen.queryByText(/ボール/)).toBeNull();
  });

  it("並んだ差分どうしで同じコードの一覧は1回だけ取る", async () => {
    // バージョン一覧と同じ並び(v3←v2、v2←v1)。v2 は両方に出る
    const calls = stubFetch({
      "share-v3": [card("A", 2)],
      "share-v2": [card("A", 1)],
      "share-v1": [card("B", 1)],
    });

    render(
      <>
        <DeckCardDiff current_code="share-v3" previous_code="share-v2" />
        <DeckCardDiff current_code="share-v2" previous_code="share-v1" />
      </>,
    );

    await waitFor(() => expect(screen.getAllByText(/^A: 1$/)).toHaveLength(2));
    expect([...calls].sort()).toEqual(["share-v1", "share-v2", "share-v3"]);
  });

  it("画面に入るまでは取らない", async () => {
    installIntersectionObserver();
    const calls = stubFetch({
      "lazy-new": [card("A", 2)],
      "lazy-old": [card("A", 1)],
    });

    render(<DeckCardDiff current_code="lazy-new" previous_code="lazy-old" />);

    // 骨格だけ出して、まだ取りに行かない
    await act(async () => {});
    expect(calls).toEqual([]);
    expect(screen.getByText("追加されたカード")).toBeTruthy();

    showAll();

    expect(await screen.findByText("A: 1")).toBeTruthy();
    expect([...calls].sort()).toEqual(["lazy-new", "lazy-old"]);
  });

  it("失敗したら取得失敗を出し、再読み込みで取り直せる", async () => {
    const failCodes = new Set(["retry-old"]);
    const calls = stubFetch(
      {
        "retry-new": [card("A", 2)],
        "retry-old": [card("A", 1)],
      },
      failCodes,
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(<DeckCardDiff current_code="retry-new" previous_code="retry-old" />);

    const retry = await screen.findByRole("button", { name: /再読み込み/ });
    // 失敗した一覧は使い回さず、取り直す
    failCodes.delete("retry-old");
    fireEvent.click(retry);

    expect(await screen.findByText("A: 1")).toBeTruthy();
    expect(calls.filter((c) => c === "retry-old")).toHaveLength(2);
    expect(calls.filter((c) => c === "retry-new")).toHaveLength(1);
  });

  it("画像は差分に出たカードのぶんだけ先読みする", async () => {
    const created: { src: string }[] = [];
    vi.stubGlobal(
      "Image",
      class {
        private _src = "";
        constructor() {
          created.push(this as unknown as { src: string });
        }
        get src() {
          return this._src;
        }
        set src(v: string) {
          this._src = v;
        }
      },
    );
    stubFetch({
      "img-new": [card("A", 2), card("B", 4), card("C", 1)],
      "img-old": [card("A", 1), card("B", 4), card("D", 1)],
    });

    render(<DeckCardDiff current_code="img-new" previous_code="img-old" />);

    await screen.findByText("A: 1");
    await waitFor(() => expect(created.length).toBeGreaterThan(0));
    expect(created.map((i) => i.src).sort()).toEqual([
      "https://img.example/A.png",
      "https://img.example/C.png",
      "https://img.example/D.png",
    ]);
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MyGymEditModal from "@app/components/organisms/MyGym/MyGymEditModal";

// 店舗の検索 API。キーワードごとに、応答を返す時点をテストから決める
let respond: Map<string, (names: string[]) => void>;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  respond = new Map();
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const keyword = new URL(url, "http://localhost").searchParams.get("keyword") ?? "";
      return new Promise<Response>((resolve) => {
        respond.set(keyword, (names) =>
          resolve(
            Response.json({
              shops: names.map((name, i) => ({ id: i + 1, name, prefecture_name: "", address: "" })),
            }),
          ),
        );
      });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function type(value: string) {
  fireEvent.change(screen.getByPlaceholderText(/店舗名・住所で検索/), { target: { value } });
  await act(() => vi.advanceTimersByTimeAsync(500));
}

async function answer(keyword: string, names: string[]) {
  await act(async () => {
    respond.get(keyword)!(names);
    await vi.advanceTimersByTimeAsync(10);
  });
}

describe("MyGymEditModal の店舗の検索", () => {
  it("打ち直して検索しているあいだは、前の結果を出したままにする", async () => {
    render(
      <MyGymEditModal isOpen onOpenChange={() => {}} userGyms={[]} limit={5} onChanged={() => {}} />,
    );
    await act(() => vi.advanceTimersByTimeAsync(500));

    await type("町");
    await answer("町", ["町のカード店"]);
    expect(screen.getByText("町のカード店")).toBeTruthy();

    await type("町田");
    expect(screen.getByText("町のカード店")).toBeTruthy();

    await answer("町田", ["町田のカード店"]);
    expect(screen.queryByText("町のカード店")).toBeNull();
    expect(screen.getByText("町田のカード店")).toBeTruthy();
  });

  it("欄を空にしたら前の結果を捨て、次に打ち始めても出さない", async () => {
    render(
      <MyGymEditModal isOpen onOpenChange={() => {}} userGyms={[]} limit={5} onChanged={() => {}} />,
    );
    await act(() => vi.advanceTimersByTimeAsync(500));

    await type("町");
    await answer("町", ["町のカード店"]);

    await type("");
    expect(screen.queryByText("町のカード店")).toBeNull();

    await type("横浜");
    expect(screen.queryByText("町のカード店")).toBeNull();
  });
});

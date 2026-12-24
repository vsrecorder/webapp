// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

import UpdateUsedDeckModal from "@app/components/organisms/Deck/Modal/UpdateUsedDeckModal";

import { RecordGetByIdResponseType } from "@app/types/record";

// 取り直しはサーバーアクションを呼ぶので、呼んだことだけを見る
const { refreshRecordingNow } = vi.hoisted(() => ({ refreshRecordingNow: vi.fn() }));
vi.mock("@app/utils/recordingNowClient", () => ({ refreshRecordingNow }));

vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast: vi.fn(() => "toast-1"),
  closeToast: vi.fn(),
}));

// jsdom は ResizeObserver を持たない
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

afterEach(() => {
  cleanup();
  refreshRecordingNow.mockClear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const json = { "content-type": "application/json" };

const record = {
  id: "r1",
  created_at: "2026-12-24T10:00:00+09:00",
  deck_id: "",
  deck_code_id: "",
  tags: [],
} as unknown as RecordGetByIdResponseType;

// バージョンの無いデッキ(選べばそのまま変更できる)
const deck = {
  id: "d1",
  created_at: "2026-12-01T10:00:00+09:00",
  name: "リザードンex",
  pokemon_sprites: [],
  tags: [],
};

// デッキを選んで「変更」を押す。記録の更新(PUT)には指定の状態を返す
async function changeDeck(status: number) {
  const put = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url) === "/api/records/r1" && init?.method === "PUT") {
        put(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ ...record, deck_id: "d1" }), { status, headers: json });
      }
      if (String(url) === "/api/decks/all") {
        return new Response(JSON.stringify([deck]), { headers: json });
      }
      return new Response("[]", { headers: json });
    }),
  );
  const setRecord = vi.fn();
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <UpdateUsedDeckModal record={record} setRecord={setRecord} isOpen onOpenChange={vi.fn()} />
    </SWRConfig>,
  );

  const input = await screen.findByLabelText("デッキ");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.click(await screen.findByText("リザードンex"));

  const button = screen.getByRole("button", { name: "変更" });
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  fireEvent.click(button);
  await waitFor(() => expect(put).toHaveBeenCalledWith(expect.objectContaining({ deck_id: "d1" })));
  return setRecord;
}

describe("UpdateUsedDeckModal", () => {
  // 取り直さないと、画面下の「続きを記録」バーに変える前のデッキが残る
  it("使用デッキを変えたら、記録中の表示を取り直す", async () => {
    const setRecord = await changeDeck(200);

    await waitFor(() => expect(refreshRecordingNow).toHaveBeenCalledTimes(1));
    expect(setRecord).toHaveBeenCalledTimes(1);
  });

  it("変更に失敗したら、取り直さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const setRecord = await changeDeck(500);

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(setRecord).not.toHaveBeenCalled();
    expect(refreshRecordingNow).not.toHaveBeenCalled();
  });
});

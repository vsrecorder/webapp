// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import UsedDeckById from "@app/components/organisms/Deck/UsedDeckById";

import { RecordGetByIdResponseType } from "@app/types/record";

// 取り直しはサーバーアクションを呼ぶので、呼んだことだけを見る
const { refreshRecordingNow } = vi.hoisted(() => ({ refreshRecordingNow: vi.fn() }));
vi.mock("@app/utils/recordingNowClient", () => ({ refreshRecordingNow }));

// バージョンの作成そのものは見ない。作り終えたところ(setDeckCode)だけをボタンで呼ぶ
vi.mock("@app/components/organisms/Deck/Modal/CreateDeckCodeModal", () => ({
  default: ({ setDeckCode }: { setDeckCode: (deckCode: unknown) => void }) => (
    <button type="button" onClick={() => setDeckCode({ id: "dc1", deck_id: "d1", code: "" })}>
      テスト用: バージョンを作り終える
    </button>
  ),
}));
vi.mock("@app/components/organisms/Deck/Modal/UpdateUsedDeckModal", () => ({ default: () => null }));
vi.mock("@app/components/organisms/Deck/UsedDeckCard", () => ({ default: () => null }));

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
  deck_id: "d1",
  deck_code_id: "",
  tags: [],
} as unknown as RecordGetByIdResponseType;

async function createVersion(status: number) {
  const put = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url) === "/api/records/r1" && init?.method === "PUT") {
        put(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ ...record, deck_code_id: "dc1" }), {
          status,
          headers: json,
        });
      }
      return new Response(JSON.stringify({ id: "d1", name: "リザードンex", pokemon_sprites: [] }), {
        headers: json,
      });
    }),
  );
  render(<UsedDeckById record={record} setRecord={vi.fn()} enableUpdateUsedDeckModal />);

  fireEvent.click(await screen.findByText("テスト用: バージョンを作り終える"));
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith(expect.objectContaining({ deck_code_id: "dc1" })),
  );
}

describe("UsedDeckById", () => {
  // 取り直さないと、画面下の「続きを記録」バーに前のスプライトが残る
  it("作ったバージョンを記録に登録したら、記録中の表示を取り直す", async () => {
    await createVersion(200);

    await waitFor(() => expect(refreshRecordingNow).toHaveBeenCalledTimes(1));
  });

  it("登録に失敗したら、取り直さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await createVersion(500);

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(refreshRecordingNow).not.toHaveBeenCalled();
  });
});

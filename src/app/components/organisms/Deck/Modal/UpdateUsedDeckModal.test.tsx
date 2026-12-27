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
      if (String(url) === "/api/decks/all?sort=activity") {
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

/*
 * バージョンの選択肢は「Ver.◯」で出す(デッキ詳細・バージョン一覧と同じ表記。以前は「バージョン：◯」)。
 */
describe("UpdateUsedDeckModal のバージョンの表記", () => {
  it("選択肢を「Ver.◯」で出す", async () => {
    const versionOf = (id: string, created_at: string) => ({
      id,
      deck_id: "d1",
      user_id: "u1",
      created_at,
      code: `code-${id}`,
      private_code_flg: true,
      memo: "",
      tags: [],
      pokemon_sprites: [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url) === "/api/decks/all?sort=activity") return new Response(JSON.stringify([deck]), { headers: json });
        if (String(url) === "/api/decks/d1/deckcodes") {
          // 新しい順に返る(先頭が最新 = Ver.2)
          return new Response(
            JSON.stringify([
              versionOf("v2", "2026-12-20T10:00:00+09:00"),
              versionOf("v1", "2026-12-01T10:00:00+09:00"),
            ]),
            { headers: json },
          );
        }
        return new Response("[]", { headers: json });
      }),
    );
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <UpdateUsedDeckModal record={record} setRecord={vi.fn()} isOpen onOpenChange={vi.fn()} />
      </SWRConfig>,
    );

    const deckInput = await screen.findByLabelText("デッキ");
    fireEvent.keyDown(deckInput, { key: "ArrowDown" });
    fireEvent.click(await screen.findByText("リザードンex"));

    const versionInput = await screen.findByLabelText("バージョン");
    fireEvent.keyDown(versionInput, { key: "ArrowDown" });

    expect((await screen.findAllByText("Ver.2")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Ver.1")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/バージョン：/)).toBeNull();
  });
});

/*
 * デッキの検索。デッキ名のほかに、アイコンのポケモン名でも探せる
 * (「ドラパ」と名付けたデッキも、アイコンがドラパルトなら「ドラパルト」で出る)。
 */
describe("UpdateUsedDeckModal のデッキの検索", () => {
  const decks = [
    { ...deck, id: "d1", name: "ドラパ", pokemon_sprites: [{ id: "0887", position: 1 }] },
    { ...deck, id: "d2", name: "サナ", pokemon_sprites: [{ id: "0282", position: 1 }] },
    { ...deck, id: "d3", name: "リザードンex", pokemon_sprites: [] },
  ];
  const sprites = [
    { id: "0282", name: "サーナイト", image_url: "" },
    { id: "0887", name: "ドラパルト", image_url: "" },
  ];

  const renderWith = (spritesResponse: () => Response) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url) === "/api/decks/all?sort=activity") return new Response(JSON.stringify(decks), { headers: json });
        if (String(url) === "/api/pokemon-sprites") return spritesResponse();
        return new Response("[]", { headers: json });
      }),
    );
    render(
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        <UpdateUsedDeckModal record={record} setRecord={vi.fn()} isOpen onOpenChange={vi.fn()} />
      </SWRConfig>,
    );
  };

  const search = async (text: string) => {
    const input = await screen.findByLabelText("デッキ");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.change(input, { target: { value: text } });
  };
  const optionNames = () =>
    [...document.querySelectorAll("[role=option]")].map((o) => decks.find((d) => o.textContent?.includes(d.name))?.name);

  // 記録作成の選択欄と同じ探し方ができるので、案内の文字もそろえる(「デッキ」だけでは伝わらない)
  it("検索欄の案内で、ポケモン名でも探せることを伝える", async () => {
    renderWith(() => new Response(JSON.stringify(sprites), { headers: json }));

    expect(await screen.findByText("デッキ名・ポケモン名で検索")).toBeTruthy();
  });

  it("アイコンのポケモン名で探せる", async () => {
    renderWith(() => new Response(JSON.stringify(sprites), { headers: json }));

    await search("どらぱると");
    await waitFor(() => expect(optionNames()).toEqual(["ドラパ"]));

    await search("サーナイト");
    await waitFor(() => expect(optionNames()).toEqual(["サナ"]));
  });

  it("デッキ名でも、これまでどおり探せる(ひらがな・カタカナ、全角・半角を区別しない)", async () => {
    renderWith(() => new Response(JSON.stringify(sprites), { headers: json }));

    await search("りざーどんＥＸ");
    await waitFor(() => expect(optionNames()).toEqual(["リザードンex"]));

    await search("さな");
    await waitFor(() => expect(optionNames()).toEqual(["サナ"]));
  });

  it("ポケモン名の一覧を取れなくても、デッキ名では探せる", async () => {
    renderWith(() => new Response("error", { status: 500 }));

    await search("どらぱ");
    await waitFor(() => expect(optionNames()).toEqual(["ドラパ"]));

    await search("どらぱると");
    await waitFor(() => expect(optionNames()).toEqual([]));
  });
});

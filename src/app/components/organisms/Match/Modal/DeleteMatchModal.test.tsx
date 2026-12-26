// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DeleteMatchModal from "@app/components/organisms/Match/Modal/DeleteMatchModal";

import { MatchGetResponseType } from "@app/types/match";
import { emptyMatchForm, readMatchEditDraft, saveMatchEditDraft } from "@app/utils/matchDraft";

// 取り直しはサーバーアクションを呼ぶので、呼んだことだけを見る
const { refreshRecordingNow } = vi.hoisted(() => ({ refreshRecordingNow: vi.fn() }));
vi.mock("@app/utils/recordingNowClient", () => ({ refreshRecordingNow }));

// 完了・失敗の通知(addToast)だけを差し替える。他の HeroUI の部品は本物を使う
vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast: vi.fn(() => "toast-1"),
  closeToast: vi.fn(),
}));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  refreshRecordingNow.mockClear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const match = { id: "m1" } as unknown as MatchGetResponseType;
const other = { id: "m2" } as unknown as MatchGetResponseType;

// 「削除する」に印を付けて削除を押す
async function pressDelete(status: number) {
  const fetchMock = vi.fn(async () => new Response("{}", { status }));
  vi.stubGlobal("fetch", fetchMock);
  const setMatches = vi.fn();
  render(
    <DeleteMatchModal
      match={match}
      setMatches={setMatches}
      isOpen
      onOpenChange={vi.fn()}
      onCloseForCallBackModal={vi.fn()}
    />,
  );

  fireEvent.click(await screen.findByRole("checkbox", { name: "削除する" }));
  fireEvent.click(screen.getByRole("button", { name: "削除" }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/matches/m1",
      expect.objectContaining({ method: "DELETE" }),
    ),
  );
  return setMatches;
}

describe("DeleteMatchModal", () => {
  // 取り直さないと、画面下の「続きを記録」バーに消す前の勝敗が残る
  it("削除できたら、一覧から外して記録中の勝敗を取り直す", async () => {
    const setMatches = await pressDelete(200);

    await waitFor(() => expect(refreshRecordingNow).toHaveBeenCalledTimes(1));
    expect(setMatches.mock.calls[0][0]([match, other])).toEqual([other]);
  });

  it("削除できたら、その対戦の書きかけの編集を端末に残さない。失敗したら残す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const draft = { ...emptyMatchForm(), memo: "書きかけ" };
    saveMatchEditDraft("m1", "base", draft);
    saveMatchEditDraft("m2", "base", draft);

    await pressDelete(500);
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(readMatchEditDraft("m1", "base")).not.toBeNull();
    cleanup();

    await pressDelete(200);
    await waitFor(() => expect(refreshRecordingNow).toHaveBeenCalledTimes(1));
    expect(readMatchEditDraft("m1", "base")).toBeNull();
    expect(readMatchEditDraft("m2", "base")).not.toBeNull();
  });

  it("削除に失敗したら、一覧も記録中の勝敗もそのままにする", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const setMatches = await pressDelete(500);

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(setMatches).not.toHaveBeenCalled();
    expect(refreshRecordingNow).not.toHaveBeenCalled();
  });
});

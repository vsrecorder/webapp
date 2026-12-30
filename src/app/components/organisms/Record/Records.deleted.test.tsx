// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Records from "@app/components/organisms/Record/Records";

import { RecordType } from "@app/types/record";
import { EMPTY_RECORD_LIST_FILTER } from "@app/utils/recordListFilter";
import { notifyRecordChanged } from "@app/utils/recordSyncClient";

/*
 * 表示中に記録を削除したとき。カードは自分の表示を消すだけなので、一覧側でも取り除かないと、
 * 最後の1件を消したときに空の案内が出ず、何も無い画面になる(2026-12-31 に報告)。
 * 削除は、カードが notifyRecordChanged(id, null) で知らせる(useRecordCard)。
 */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/records",
  useSearchParams: () => new URLSearchParams(),
}));

// カードの中身は見ないので、記録の ID だけを出す
vi.mock("@app/components/organisms/Record/UnofficialEventRecord", () => ({
  default: ({ recordData }: { recordData: RecordType }) => (
    <div data-testid="card">{recordData.data.id}</div>
  ),
}));

const record = (id: string, eventDate = "2026-12-20T00:00:00Z") =>
  ({
    cursor: `c-${id}`,
    data: { id, unofficial_event_id: `e-${id}`, event_date: eventDate, created_at: eventDate },
  }) as unknown as RecordType;

const page = (records: RecordType[], rest: object = {}) => ({
  limit: 10,
  records,
  has_next: false,
  ...rest,
});

// 呼ばれた順にページを返す(最後のページは返し続ける)
const stubPages = (...pages: object[]) => {
  let index = 0;
  const fetchMock = vi.fn(async (url: string) => {
    void url;
    const body = pages[Math.min(index, pages.length - 1)];
    index += 1;
    return new Response(JSON.stringify(body));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const cardIds = () => screen.queryAllByTestId("card").map((el) => el.textContent);
const remove = (id: string) => act(async () => notifyRecordChanged(id, null));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.cookie = "recordListShape=; path=/; max-age=0";
});

describe("表示中に記録を削除したとき", () => {
  it("最後の1件を消したら、空の案内を出し、空になったことを親へ知らせる", async () => {
    stubPages(page([record("r1")], { total_count: 1 }));
    const onEmptyChange = vi.fn();
    const onHasRecordsChange = vi.fn();
    const onTotalCountChange = vi.fn();
    render(
      <Records
        event_type="all"
        onEmptyChange={onEmptyChange}
        onHasRecordsChange={onHasRecordsChange}
        onTotalCountChange={onTotalCountChange}
      />,
    );
    await waitFor(() => expect(cardIds()).toEqual(["r1"]));

    await remove("r1");

    expect(screen.getByText("記録を作成しましょう")).toBeTruthy();
    // 消した記録の月の見出しも残さない
    expect(screen.queryByText("2026年12月")).toBeNull();
    expect(onEmptyChange).toHaveBeenLastCalledWith(true);
    expect(onHasRecordsChange).toHaveBeenLastCalledWith(false);
    expect(onTotalCountChange).toHaveBeenLastCalledWith(0, "all");
  });

  it("絞り込み中に最後の1件を消したら、「条件に合う記録はありません」を出す", async () => {
    stubPages(page([record("r1")], { total_count: 1 }));
    render(<Records event_type="all" filter={{ ...EMPTY_RECORD_LIST_FILTER, q: "リザードン" }} />);
    await waitFor(() => expect(cardIds()).toEqual(["r1"]));

    await remove("r1");

    expect(screen.getByText("条件に合う記録はありません")).toBeTruthy();
  });

  it("残りがあれば、消した記録と、その月の見出し・件数だけを減らす", async () => {
    stubPages(page([record("r1"), record("r2", "2026-11-20T00:00:00Z")], { total_count: 2 }));
    const onTotalCountChange = vi.fn();
    render(<Records event_type="all" onTotalCountChange={onTotalCountChange} />);
    await waitFor(() => expect(cardIds()).toEqual(["r1", "r2"]));

    await remove("r1");

    expect(cardIds()).toEqual(["r2"]);
    expect(screen.queryByText("2026年12月")).toBeNull();
    expect(screen.getByText("2026年11月")).toBeTruthy();
    expect(screen.queryByText("記録を作成しましょう")).toBeNull();
    expect(onTotalCountChange).toHaveBeenLastCalledWith(1, "all");
  });

  it("記録の変更・この一覧に無い記録の削除では、一覧も件数も変えない", async () => {
    stubPages(page([record("r1")], { total_count: 1 }));
    const onTotalCountChange = vi.fn();
    render(<Records event_type="all" onTotalCountChange={onTotalCountChange} />);
    await waitFor(() => expect(cardIds()).toEqual(["r1"]));

    await act(async () => notifyRecordChanged("r1", record("r1").data));
    await remove("other");

    expect(cardIds()).toEqual(["r1"]);
    expect(onTotalCountChange).toHaveBeenLastCalledWith(1, "all");
  });

  it("読み込んだ分をすべて消しても続きがあれば、空とは言わず続きを読む", async () => {
    const fetchMock = stubPages(
      page([record("r1")], { has_next: true, total_count: 2 }),
      page([record("r2")]),
    );
    render(<Records event_type="all" />);
    await waitFor(() => expect(cardIds()).toEqual(["r1"]));

    await remove("r1");

    await waitFor(() => expect(cardIds()).toEqual(["r2"]));
    expect(screen.queryByText("記録を作成しましょう")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(fetchMock.mock.calls[1][0], "http://localhost").searchParams.get("cursor")).toBe("c-r1");
  });

  it("続きの取得に失敗したら、取り直しを繰り返さずエラーを出す", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(page([record("r1")], { has_next: true }))))
      .mockResolvedValue(new Response("error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<Records event_type="all" />);
    await waitFor(() => expect(cardIds()).toEqual(["r1"]));

    await remove("r1");

    expect(await screen.findByText("記録の取得に失敗しました")).toBeTruthy();
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(2);
    errorSpy.mockRestore();
  });

  it("件数を切った一覧(limit)では、消した分を次の記録で埋め、すべて消えるまで空にしない", async () => {
    const fetchMock = stubPages(page([record("r1"), record("r2"), record("r3")]));
    render(<Records event_type="all" limit={2} disable_more_load />);
    await waitFor(() => expect(cardIds()).toEqual(["r1", "r2"]));

    await remove("r1");
    expect(cardIds()).toEqual(["r2", "r3"]);

    await remove("r2");
    await remove("r3");
    expect(cardIds()).toEqual([]);
    expect(screen.getByText("記録を作成しましょう")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("裏の取り直しが、消す前の一覧を返しても、消した記録を戻さない", async () => {
    let respond: (res: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (respond = resolve))));
    const initialPage = page([record("r1"), record("r2")]) as never;
    render(<Records event_type="all" initialPage={initialPage} />);
    expect(cardIds()).toEqual(["r1", "r2"]);

    await remove("r1");
    await act(async () =>
      respond(new Response(JSON.stringify(page([record("r1"), record("r2")], { total_count: 2 })))),
    );

    expect(cardIds()).toEqual(["r2"]);
  });
});

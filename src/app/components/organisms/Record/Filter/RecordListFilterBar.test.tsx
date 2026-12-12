// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import RecordListFilterBar from "@app/components/organisms/Record/Filter/RecordListFilterBar";

import { EMPTY_RECORD_LIST_FILTER, RecordListFilter } from "@app/utils/recordListFilter";
import { currentYearMonth } from "@app/utils/yearMonth";

/*
 * 記録一覧の絞り込みのバーとシート。
 *
 * - 効いている条件はチップで見え、× でその条件だけ外せる
 * - シートでの選択は「この条件で表示」まで一覧に反映しない(下書き)
 * - キーワードは空白を詰めて渡し、語が多すぎるときは表示させない
 */

// jsdom は ResizeObserver を持たない(バーを貼り付ける useFixedBarAlignment が使う)
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

// 選択肢の取得はここでは確かめない(固定の選択肢を返す)
vi.mock("@app/components/organisms/Record/Filter/useRecordListFilterOptions", () => ({
  useRecordListFilterOptions: () => ({
    monthOptions: [
      { value: "2026-12", label: "2026年12月" },
      { value: "2026-11", label: "2026年11月" },
    ],
    yearOptions: ["2026", "2025"],
    environmentOptions: [
      { id: "m3", title: "ムニキスゼロ", from_date: "2026-11-27T00:00:00+09:00" },
      { id: "m2a", title: "MEGAドリームex", from_date: "2026-10-31T00:00:00+09:00" },
    ],
    seasonOptions: [
      { value: "2027", label: "チャンピオンシップシリーズ2027" },
      { value: "2026", label: "チャンピオンシップシリーズ2026" },
    ],
    currentSeason: "2027",
    markOptions: [
      { id: "HIJ", marks: "H・I・J", from_date: "2026-01-23T00:00:00+09:00", to_date: "2027-01-21T00:00:00+09:00" },
      { id: "GHIJ", marks: "G・H・I・J", from_date: "2025-12-19T00:00:00+09:00", to_date: "2026-01-22T00:00:00+09:00" },
    ],
    currentMark: "HIJ",
    deckOptions: [
      { id: "01KDECK0000000000000000002", name: "サーナイトex" },
      { id: "01KDECK0000000000000000001", name: "ドラパルトex" },
    ],
    isDecksLoading: false,
    tagOptions: [
      { id: "01KTAG00000000000000000001", name: "優勝" },
      { id: "01KTAG00000000000000000002", name: "準優勝" },
      { id: "01KTAG00000000000000000003", name: "ボムあり" },
    ],
  }),
}));

afterEach(() => {
  cleanup();
});

const renderBar = (filter: RecordListFilter = EMPTY_RECORD_LIST_FILTER) => {
  const onChange = vi.fn();
  render(<RecordListFilterBar userId="user-1" filter={filter} tab="all" onChange={onChange} />);
  return onChange;
};

const openSheet = async () => {
  fireEvent.click(screen.getByRole("button", { name: /^絞り込み/ }));
  return screen.findByRole("dialog");
};

describe("RecordListFilterBar", () => {
  it("条件が無いときはボタンだけを出す", () => {
    renderBar();

    expect(screen.getByRole("button", { name: "絞り込み" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /の条件を外す$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "すべて解除" })).toBeNull();
  });

  it("スクロールしても見えるよう、タブの直下に position:fixed で貼り付く", () => {
    renderBar();

    const bar = screen.getByRole("button", { name: "絞り込み" }).closest<HTMLElement>(".app-dot-bg-plain");
    expect(bar?.style.position).toBe("fixed");
    expect(bar?.className).toContain("top-25");
  });

  it("効いている条件をチップで出し、× でその条件だけ外す", () => {
    const onChange = renderBar({
      ...EMPTY_RECORD_LIST_FILTER,
      env: "m3",
      deck: "01KDECK0000000000000000001",
      q: "幕張",
    });

    expect(screen.getByRole("button", { name: "絞り込み(3件の条件)" })).toBeTruthy();
    expect(screen.getByText("『ムニキスゼロ』")).toBeTruthy();
    expect(screen.getByText("ドラパルトex")).toBeTruthy();
    expect(screen.getByText("「幕張」")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "ドラパルトexの条件を外す" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...EMPTY_RECORD_LIST_FILTER, env: "m3", q: "幕張" });

    fireEvent.click(screen.getByRole("button", { name: "すべて解除" }));
    expect(onChange).toHaveBeenLastCalledWith(EMPTY_RECORD_LIST_FILTER);
  });

  it("シートでの選択は「この条件で表示」で渡す。キーワードは空白を詰める", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "シティリーグ" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "優勝" }));
    fireEvent.change(within(dialog).getByRole("combobox", { name: "使用デッキ" }), {
      target: { value: "01KDECK0000000000000000002" },
    });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "キーワード" }), {
      target: { value: "  サーナイト　 幕張 " },
    });
    // 選んでいる間は一覧に反映しない
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));

    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_RECORD_LIST_FILTER,
      deck: "01KDECK0000000000000000002",
      tag: "01KTAG00000000000000000001",
      type: "2",
      q: "サーナイト 幕張",
    });
  });

  it("シートを開いたときに積まれた履歴の巻き戻しが着地してから、条件を反映する", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();
    // シートを開くと、ブラウザバックで閉じられるよう目印付きの履歴が積まれている
    window.history.replaceState({ vsrModalDepth: 1 }, "", window.location.href);

    try {
      fireEvent.click(within(dialog).getByRole("button", { name: "シティリーグ" }));
      fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
      // 巻き戻し(popstate)の前に URL を書き換えると、目印が消えて履歴が1つ残る
      expect(onChange).not.toHaveBeenCalled();

      // 巻き戻しの着地
      window.history.replaceState(null, "", window.location.href);
      window.dispatchEvent(new PopStateEvent("popstate"));

      await waitFor(() => expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, type: "2" }));
    } finally {
      window.history.replaceState(null, "", window.location.href);
    }
  });

  it("種別・タグはもう一度押すと外れる", async () => {
    const onChange = renderBar({ ...EMPTY_RECORD_LIST_FILTER, type: "2" });
    const dialog = await openSheet();

    const cityLeague = within(dialog).getByRole("button", { name: "シティリーグ" });
    expect(cityLeague.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(cityLeague);
    expect(cityLeague.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith(EMPTY_RECORD_LIST_FILTER);
  });

  it("期間は年月と対戦環境のどちらか一方。年月は当月、対戦環境はいまの環境から始める", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    // 「指定なし」でも欄は出したまま(切り替えでシートの高さが変わらない)。操作はできない
    const none = within(dialog).getByRole("combobox", { name: "期間" }) as HTMLSelectElement;
    expect(none.disabled).toBe(true);
    expect(none.selectedOptions[0]?.textContent).toBe("すべての期間");

    fireEvent.click(within(dialog).getByRole("button", { name: "年月" }));
    const month = within(dialog).getByRole("combobox", { name: "年月" }) as HTMLSelectElement;
    expect(month.value).toBe(currentYearMonth());

    fireEvent.click(within(dialog).getByRole("button", { name: "対戦環境" }));
    expect(within(dialog).queryByRole("combobox", { name: "年月" })).toBeNull();
    const env = within(dialog).getByRole("combobox", { name: "対戦環境" }) as HTMLSelectElement;
    expect(env.value).toBe("m3");

    fireEvent.change(env, { target: { value: "m2a" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, env: "m2a" });
  });

  it("年でも選べる。今年から始め、チップは「2026年」", async () => {
    const onChange = renderBar({ ...EMPTY_RECORD_LIST_FILTER, env: "m3" });
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "年" }));
    const year = within(dialog).getByRole("combobox", { name: "年" }) as HTMLSelectElement;
    expect(year.value).toBe(currentYearMonth().slice(0, 4));
    fireEvent.change(year, { target: { value: "2025" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, year: "2025" });
    cleanup();

    const onChange2 = renderBar({ ...EMPTY_RECORD_LIST_FILTER, year: "2025" });
    fireEvent.click(screen.getByRole("button", { name: "2025年の条件を外す" }));
    expect(onChange2).toHaveBeenLastCalledWith(EMPTY_RECORD_LIST_FILTER);
  });

  it("シーズン・レギュレーションマークでも選べる。いまのものから始め、ほかの期間の値は外す", async () => {
    const onChange = renderBar({ ...EMPTY_RECORD_LIST_FILTER, env: "m3" });
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "シーズン" }));
    expect(within(dialog).queryByRole("combobox", { name: "対戦環境" })).toBeNull();
    const season = within(dialog).getByRole("combobox", { name: "シーズン" }) as HTMLSelectElement;
    expect(season.value).toBe("2027");
    fireEvent.change(season, { target: { value: "2026" } });

    fireEvent.click(within(dialog).getByRole("button", { name: "レギュレーションマーク" }));
    const reg = within(dialog).getByRole("combobox", { name: "レギュレーションマーク" }) as HTMLSelectElement;
    expect(reg.value).toBe("HIJ");
    expect(reg.selectedOptions[0]?.textContent).toBe("『H・I・J』");
    fireEvent.change(reg, { target: { value: "GHIJ" } });

    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, mark: "GHIJ" });
  });

  it("シーズン・レギュレーションマークのチップを出し、× で外す", () => {
    const onChange = renderBar({ ...EMPTY_RECORD_LIST_FILTER, season: "2026" });
    fireEvent.click(screen.getByRole("button", { name: "シーズン2026の条件を外す" }));
    expect(onChange).toHaveBeenLastCalledWith(EMPTY_RECORD_LIST_FILTER);
    cleanup();

    const onChange2 = renderBar({ ...EMPTY_RECORD_LIST_FILTER, mark: "HIJ" });
    fireEvent.click(screen.getByRole("button", { name: "『H・I・J』の条件を外す" }));
    expect(onChange2).toHaveBeenLastCalledWith(EMPTY_RECORD_LIST_FILTER);
  });

  it("レギュレーションは期間と一緒に選べ、もう一度押すと外れる。チップの × でも外す", async () => {
    const onChange = renderBar({ ...EMPTY_RECORD_LIST_FILTER, season: "2026" });
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "殿堂" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "エクストラ" }));
    expect(within(dialog).getByRole("button", { name: "エクストラ" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(dialog).getByRole("button", { name: "殿堂" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, season: "2026", reg: "2" });
    cleanup();

    const onChange2 = renderBar({ ...EMPTY_RECORD_LIST_FILTER, reg: "2", q: "幕張" });
    expect(screen.getByRole("button", { name: "絞り込み(2件の条件)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "エクストラの条件を外す" }));
    expect(onChange2).toHaveBeenLastCalledWith({ ...EMPTY_RECORD_LIST_FILTER, q: "幕張" });
  });

  it("タグは複数選べる。選んだ順に渡し、もう一度押すとそのタグだけ外れる", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "準優勝" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "優勝" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "ボムあり" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "準優勝" }));

    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_RECORD_LIST_FILTER,
      tag: "01KTAG00000000000000000001,01KTAG00000000000000000003",
    });
  });

  it("複数のタグは1つずつチップにし、× でそのタグだけ外す", () => {
    const onChange = renderBar({
      ...EMPTY_RECORD_LIST_FILTER,
      tag: "01KTAG00000000000000000001,01KTAG00000000000000000002",
    });

    expect(screen.getByRole("button", { name: "絞り込み(2件の条件)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "優勝の条件を外す" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...EMPTY_RECORD_LIST_FILTER, tag: "01KTAG00000000000000000002" });
  });

  it("キーワードの語が多すぎるときは表示させない", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.change(within(dialog).getByRole("textbox", { name: "キーワード" }), {
      target: { value: "a b c d e f" },
    });

    const apply = within(dialog).getByRole("button", { name: "この条件で表示" });
    await waitFor(() => expect(apply.hasAttribute("disabled") || apply.getAttribute("data-disabled")).toBeTruthy());
    expect(within(dialog).getByText("語は5つまでです")).toBeTruthy();

    fireEvent.click(apply);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("「条件をクリア」は下書きを空にする(表示までは一覧に反映しない)", async () => {
    const onChange = renderBar({ ...EMPTY_RECORD_LIST_FILTER, type: "1", q: "幕張" });
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "条件をクリア" }));
    expect((within(dialog).getByRole("textbox", { name: "キーワード" }) as HTMLInputElement).value).toBe("");
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith(EMPTY_RECORD_LIST_FILTER);
  });
});

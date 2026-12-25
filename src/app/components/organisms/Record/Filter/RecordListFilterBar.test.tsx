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

// jsdom は寸法を持たない(scrollWidth・clientWidth はどちらも 0)。チップの列がはみ出しているか
// どうかを決めるため、要素の幅を差し替える。戻り値で元に戻す
function stubRowWidths({ scrollWidth, clientWidth }: { scrollWidth: number; clientWidth: number }) {
  const original = {
    scrollWidth: Object.getOwnPropertyDescriptor(Element.prototype, "scrollWidth"),
    clientWidth: Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth"),
  };
  Object.defineProperty(Element.prototype, "scrollWidth", { configurable: true, get: () => scrollWidth });
  Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get: () => clientWidth });
  return () => {
    if (original.scrollWidth) Object.defineProperty(Element.prototype, "scrollWidth", original.scrollWidth);
    if (original.clientWidth) Object.defineProperty(Element.prototype, "clientWidth", original.clientWidth);
  };
}

// 選択肢の取得はここでは確かめない(固定の選択肢を返す)。受け取った指定だけ控える
const optionsCalls = vi.hoisted(() => [] as unknown[]);
vi.mock("@app/components/organisms/Record/Filter/useRecordListFilterOptions", () => ({
  useRecordListFilterOptions: (params: unknown) => (optionsCalls.push(params), {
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
      { id: "01KDECK0000000000000000003", name: "タケルライコex", archived: false, sprites: [] },
      {
        id: "01KDECK0000000000000000002",
        name: "サーナイトex",
        archived: false,
        sprites: [{ id: "0282", position: 1 }],
      },
      { id: "01KDECK0000000000000000001", name: "ドラパルトex", archived: true, sprites: [] },
    ],
    deckNames: new Map([
      ["01KDECK0000000000000000003", "タケルライコex"],
      ["01KDECK0000000000000000002", "サーナイトex"],
      ["01KDECK0000000000000000001", "ドラパルトex"],
    ]),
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

// 使用デッキの欄(押すと候補が開くボタン)
const deckButton = (dialog: HTMLElement) => within(dialog).getByRole("button", { name: /^使用デッキ: / });
const deckOptionNames = (dialog: HTMLElement) =>
  within(within(dialog).getByRole("listbox"))
    .getAllByRole("option")
    .map((option) => option.textContent);
const pickDeck = (dialog: HTMLElement, name: string | RegExp) => {
  fireEvent.click(deckButton(dialog));
  fireEvent.click(within(dialog).getByRole("option", { name }));
};

describe("RecordListFilterBar", () => {
  it("シートの選択肢のチップは、中央に寄せて並べる(デッキ一覧のシートと同じ)", async () => {
    renderBar();
    const dialog = await openSheet();

    // 期間の選び方・レギュレーション・公式イベントの種別・タグ・戦績の集計
    for (const name of ["月別", "スタンダード", "シティリーグ", "ボムあり", "集計対象外"]) {
      const chip = within(dialog)
        .getAllByRole("button")
        .find((button) => button.textContent?.includes(name) && button.hasAttribute("aria-pressed"));
      expect(chip, name).toBeTruthy();
      expect(chip!.parentElement?.className, name).toContain("justify-center");
    }
  });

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

  it("チップの列は横にだけ送れる(縦のスクロールの箱にしない)。ページでもモーダルの中でも", () => {
    // overflow-x-auto だけだと overflow-y も auto に計算され、iOS ではチップが横にあふれている間、
    // 縦のフリックをこの列が受け取ってチップが上下に跳ねる(デッキの記録一覧モーダルで報告)
    // (モーダルの中の列は、はみ出している間だけ横スクロールにする。ここははみ出している場合)
    const restore = stubRowWidths({ scrollWidth: 500, clientWidth: 300 });
    try {
      for (const placement of ["page", "inline"] as const) {
        render(
          <RecordListFilterBar
            userId="user-1"
            filter={EMPTY_RECORD_LIST_FILTER}
            tab="all"
            onChange={vi.fn()}
            placement={placement}
          />,
        );
        const row = screen
          .getByRole("button", { name: "絞り込み" })
          .closest<HTMLElement>("[class*='overflow-x-auto']");
        expect(row, placement).toBeTruthy();
        expect(row!.className, placement).toContain("overflow-y-hidden");
        expect(row!.className, placement).toContain("overscroll-x-contain");
        // 列の上から始めた縦の動きは外の一覧へ渡す(モーダルの中の contain を縦だけ auto に戻す)
        expect(row!.className, placement).toContain("overscroll-y-auto");
        cleanup();
      }
    } finally {
      restore();
    }
  });

  it("モーダルの中では、チップが収まっている間は列をスクロールの箱にしない(空きから始めたスワイプを止めさせない)", () => {
    // overflow の指定を持つのにはみ出していない要素から始めたスワイプは、iOS のモーダルの中で
    // react-aria(usePreventScroll)が止める。「絞り込み」の右の空きに指を置くと一覧が縦に動かなかった
    const restore = stubRowWidths({ scrollWidth: 300, clientWidth: 300 });
    try {
      render(
        <RecordListFilterBar
          userId="user-1"
          filter={EMPTY_RECORD_LIST_FILTER}
          tab="all"
          onChange={vi.fn()}
          placement="inline"
        />,
      );
      const row = screen.getByRole("button", { name: "絞り込み" }).parentElement!;
      // 両方の向きを visible にする(片方でも hidden・auto が残ると、もう片方も auto に計算されて箱のまま)
      expect(row.className).toContain("overflow-visible");
      expect(row.className).not.toContain("overflow-x-auto");
      expect(row.className).not.toContain("overflow-y-hidden");
      cleanup();

      // ページのバーは、止める処理が動かないのでそのまま(横スクロールの指定を外さない)
      render(
        <RecordListFilterBar
          userId="user-1"
          filter={EMPTY_RECORD_LIST_FILTER}
          tab="all"
          onChange={vi.fn()}
        />,
      );
      const pageRow = screen.getByRole("button", { name: "絞り込み" }).parentElement!;
      expect(pageRow.className).toContain("overflow-x-auto");
    } finally {
      restore();
    }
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
    fireEvent.click(within(dialog).getByRole("radio", { name: "利用中" }));
    pickDeck(dialog, /サーナイトex/);
    fireEvent.change(within(dialog).getByRole("textbox", { name: "キーワード" }), {
      target: { value: "  サーナイト　 幕張 " },
    });
    // 選んでいる間は一覧に反映しない
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));

    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_RECORD_LIST_FILTER,
      decks: "inuse",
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

    fireEvent.click(within(dialog).getByRole("button", { name: "月別" }));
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

    fireEvent.click(within(dialog).getByRole("button", { name: "年別" }));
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

  it("戦績の集計は集計対象・集計対象外のどちらかを選び、もう一度押すと外れる。チップの × でも外す", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "集計対象" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "集計対象外" }));
    expect(within(dialog).getByRole("button", { name: "集計対象外" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(dialog).getByRole("button", { name: "集計対象" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, stats: "excluded" });
    cleanup();

    const onChange2 = renderBar({ ...EMPTY_RECORD_LIST_FILTER, stats: "excluded", reg: "1" });
    expect(screen.getByRole("button", { name: "絞り込み(2件の条件)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "集計対象外の記録の条件を外す" }));
    expect(onChange2).toHaveBeenLastCalledWith({ ...EMPTY_RECORD_LIST_FILTER, reg: "1" });
  });

  it("使用デッキは利用中のタブから始め、候補の先頭は指定なし。タブで候補を分ける", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    expect(within(dialog).getByRole("radio", { name: "利用中" }).getAttribute("aria-checked")).toBe("true");
    expect(deckButton(dialog).textContent).toContain("指定なし");
    // 候補は押すまで出さない
    expect(within(dialog).queryByRole("listbox")).toBeNull();
    fireEvent.click(deckButton(dialog));
    expect(deckButton(dialog).getAttribute("aria-expanded")).toBe("true");
    expect(deckOptionNames(dialog)).toEqual(["指定なし", "利用中のすべてのデッキ", "タケルライコex", "サーナイトex"]);
    expect(within(dialog).getByRole("option", { name: "指定なし" }).getAttribute("aria-selected")).toBe("true");

    // 指定なしのままタブを切り替えても、指定なしのまま
    fireEvent.click(within(dialog).getByRole("radio", { name: "アーカイブ済み" }));
    expect(deckOptionNames(dialog)).toEqual(["指定なし", "アーカイブ済みのすべてのデッキ", "ドラパルトex"]);
    expect(deckButton(dialog).textContent).toContain("指定なし");

    fireEvent.click(within(dialog).getByRole("option", { name: "アーカイブ済みのすべてのデッキ" }));
    // 選ぶと候補を閉じる
    expect(within(dialog).queryByRole("listbox")).toBeNull();
    expect(deckButton(dialog).textContent).toContain("アーカイブ済みのすべてのデッキ");
    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, decks: "archived" });
  });

  it("何も触らずに表示すれば、デッキで絞らない", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith(EMPTY_RECORD_LIST_FILTER);
  });

  it("候補にも選んだ欄にもデッキのスプライトを出す", async () => {
    renderBar();
    const dialog = await openSheet();

    fireEvent.click(deckButton(dialog));
    const option = within(dialog).getByRole("option", { name: /サーナイトex/ });
    // 2枠(無い枠は unknown で埋める)
    expect(option.querySelectorAll("img").length).toBe(2);
    // 指定なし・すべてのデッキの行にはスプライトを出さない
    expect(within(dialog).getByRole("option", { name: "指定なし" }).querySelectorAll("img").length).toBe(0);

    expect(deckButton(dialog).querySelectorAll("img").length).toBe(0);
    fireEvent.click(option);
    expect(deckButton(dialog).textContent).toContain("サーナイトex");
    expect(deckButton(dialog).querySelectorAll("img").length).toBe(2);
  });

  it("デッキを選ぶとその側も持つ。タブを切り替えると切り替えた先のすべてになる", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    pickDeck(dialog, /サーナイトex/);
    fireEvent.click(within(dialog).getByRole("radio", { name: "アーカイブ済み" }));
    expect(deckButton(dialog).textContent).toContain("アーカイブ済みのすべてのデッキ");
    expect(deckButton(dialog).querySelectorAll("img").length).toBe(0);

    fireEvent.click(within(dialog).getByRole("radio", { name: "利用中" }));
    pickDeck(dialog, /タケルライコex/);
    fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, decks: "inuse", deck: "01KDECK0000000000000000003" });
  });

  it("アーカイブ済みのデッキで絞っているときは、開くとアーカイブ済みの側を出す(側を持たない URL でも)", async () => {
    renderBar({ ...EMPTY_RECORD_LIST_FILTER, deck: "01KDECK0000000000000000001" });
    const dialog = await openSheet();

    expect(within(dialog).getByRole("radio", { name: "アーカイブ済み" }).getAttribute("aria-checked")).toBe("true");
    expect(deckButton(dialog).textContent).toContain("ドラパルトex");
    fireEvent.click(deckButton(dialog));
    expect(within(dialog).getByRole("option", { name: /ドラパルトex/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("URL の側と食い違っていても、選んでいるデッキのいまの側を出す(絞ったあとでアーカイブしたデッキ)", async () => {
    renderBar({ ...EMPTY_RECORD_LIST_FILTER, decks: "inuse", deck: "01KDECK0000000000000000001" });
    const dialog = await openSheet();

    expect(within(dialog).getByRole("radio", { name: "アーカイブ済み" }).getAttribute("aria-checked")).toBe("true");
    expect(deckButton(dialog).textContent).toContain("ドラパルトex");
  });

  it("候補を開いたとき一覧を見える位置へ動かすのは1回だけ(再描画のたびに動かすと本文を送れない)", async () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      renderBar();
      const dialog = await openSheet();

      fireEvent.click(deckButton(dialog));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      // タブの切り替え・種別の選択で再描画しても、動かし直さない
      fireEvent.click(within(dialog).getByRole("radio", { name: "アーカイブ済み" }));
      fireEvent.click(within(dialog).getByRole("button", { name: "シティリーグ" }));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("使用デッキのチップ: デッキはその名前、側だけなら「利用中のデッキ」。× で両方外す", () => {
    const onChange = renderBar({ ...EMPTY_RECORD_LIST_FILTER, decks: "archived", deck: "01KDECK0000000000000000001" });
    fireEvent.click(screen.getByRole("button", { name: "ドラパルトexの条件を外す" }));
    expect(onChange).toHaveBeenLastCalledWith(EMPTY_RECORD_LIST_FILTER);
    cleanup();

    const onChange2 = renderBar({ ...EMPTY_RECORD_LIST_FILTER, decks: "inuse" });
    fireEvent.click(screen.getByRole("button", { name: "利用中のデッキの条件を外す" }));
    expect(onChange2).toHaveBeenLastCalledWith(EMPTY_RECORD_LIST_FILTER);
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

  describe("デッキの記録一覧モーダル(placement=inline・deckId)", () => {
    const renderInline = (filter: RecordListFilter = EMPTY_RECORD_LIST_FILTER) => {
      const onChange = vi.fn();
      render(
        <RecordListFilterBar
          userId="user-1"
          filter={filter}
          tab="all"
          onChange={onChange}
          placement="inline"
          deckId="01KDECK0000000000000000002"
        />,
      );
      return onChange;
    };

    it("流れの中に置き(貼り付けない)、チップはページと同じく横スクロールの1行に並べる", () => {
      // チップが幅に収まらない場合(収まっている間は横スクロールの指定を外す。別のテストで確かめる)
      const restore = stubRowWidths({ scrollWidth: 500, clientWidth: 300 });
      try {
        renderInline({ ...EMPTY_RECORD_LIST_FILTER, reg: "1", type: "4" });

        const row = screen.getByRole("button", { name: /^絞り込み/ }).parentElement as HTMLElement;
        expect(row.className).toContain("overflow-x-auto");
        expect(row.className).not.toContain("flex-wrap");
        expect(document.querySelector(".app-dot-bg-plain")).toBeNull();
        expect(screen.getByRole("button", { name: "すべて解除" })).toBeTruthy();
      } finally {
        restore();
      }
    });

    it("シートに使用デッキの項目を出さず、ほかの条件はそのまま選べる。選択肢の取得にはデッキを伝える", async () => {
      optionsCalls.length = 0;
      const onChange = renderInline();
      const dialog = await openSheet();

      expect(within(dialog).queryByRole("button", { name: /^使用デッキ: / })).toBeNull();
      expect(within(dialog).queryByText("使用デッキ")).toBeNull();
      expect(optionsCalls).toContainEqual(expect.objectContaining({ enabled: true, deckId: "01KDECK0000000000000000002" }));

      fireEvent.click(within(dialog).getByRole("button", { name: "スタンダード" }));
      fireEvent.click(within(dialog).getByRole("button", { name: "ジムイベント" }));
      fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
      await waitFor(() =>
        expect(onChange).toHaveBeenCalledWith({ ...EMPTY_RECORD_LIST_FILTER, reg: "1", type: "4" }),
      );
    });
  });
});


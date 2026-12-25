// @vitest-environment jsdom
import { useDisclosure } from "@heroui/react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DeckListFilterBar from "@app/components/organisms/Deck/Filter/DeckListFilterBar";
import DeckListFilterSheet from "@app/components/organisms/Deck/Filter/DeckListFilterSheet";

import { DeckListFilter, EMPTY_DECK_LIST_FILTER } from "@app/utils/deckListFilter";
import { currentYearMonth } from "@app/utils/yearMonth";

/*
 * デッキ一覧の絞り込みのバーとシート。
 *
 * - 効いている条件はチップで見え、× でその条件だけ外せる(記録での使用は期間ごと1つ)
 * - シートでの選択は「この条件で表示」まで一覧に反映しない(下書き)
 * - 記録での使用と期間は1つの条件(使用を外すと期間も外れ、期間だけを選ぶと「使ったデッキ」になる)
 */

// jsdom は ResizeObserver を持たない(端のフェードの useScrollEdges が使う)
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const TAG_ACE = "01KTAG00000000000000000001";
const TAG_MINE = "01KTAG00000000000000000002";

// 選択肢の取得はここでは確かめない(固定の選択肢を返す)。受け取った指定だけ控える
const optionsCalls = vi.hoisted(() => [] as Array<Record<string, unknown>>);
vi.mock("@app/components/organisms/Deck/Filter/useDeckListFilterOptions", () => ({
  useDeckListFilterOptions: (params: Record<string, unknown>) => (optionsCalls.push(params), {
    monthOptions: [
      { value: "2026-12", label: "2026年12月" },
      { value: "2026-11", label: "2026年11月" },
    ],
    yearOptions: ["2026", "2025"],
    environmentOptions: [{ id: "m3", title: "ムニキスゼロ", from_date: "2026-11-27T00:00:00+09:00" }],
    seasonOptions: [{ value: "2027", label: "チャンピオンシップシリーズ2027" }],
    currentSeason: "2027",
    markOptions: [
      { id: "HIJ", marks: "H・I・J", from_date: "2026-01-23T00:00:00+09:00", to_date: "2027-01-21T00:00:00+09:00" },
    ],
    currentMark: "HIJ",
    tagOptions: [
      { id: "01KTAG00000000000000000001", name: "プライムキャッチャー", preset_flg: true },
      { id: "01KTAG00000000000000000002", name: "大会用", preset_flg: false },
    ],
  }),
}));

// シートを閉じ終えるのを待つ処理は、その場で進める
vi.mock("@app/utils/modalHistory", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/modalHistory")>()),
  navigateAfterModalClose: (navigate: () => void) => navigate(),
}));

afterEach(() => {
  cleanup();
  optionsCalls.length = 0;
});

// バーとシートを、置き場(templates/Decks)と同じ形でつなぐ
function Harness({ filter, onChange }: { filter: DeckListFilter; onChange: (filter: DeckListFilter) => void }) {
  const { isOpen, onOpen, onOpenChange, onClose } = useDisclosure();
  return (
    <>
      <DeckListFilterBar
        userId="user-1"
        filter={filter}
        onChange={onChange}
        onOpen={onOpen}
        sort=""
        onOpenSort={() => {}}
      />
      <DeckListFilterSheet
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        onClose={onClose}
        userId="user-1"
        filter={filter}
        onApply={onChange}
      />
    </>
  );
}

const renderBar = (patch: Partial<DeckListFilter> = {}) => {
  const onChange = vi.fn();
  render(<Harness filter={{ ...EMPTY_DECK_LIST_FILTER, ...patch }} onChange={onChange} />);
  return onChange;
};

const openSheet = async () => {
  fireEvent.click(screen.getByRole("button", { name: /^絞り込み/ }));
  return screen.findByRole("dialog");
};
const apply = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole("button", { name: "この条件で表示" }));
const chip = (dialog: HTMLElement, name: string) => within(dialog).getByRole("button", { name });
const chipLabels = () =>
  screen.getAllByRole("button", { name: /の条件を外す$/ }).map((button) => button.getAttribute("aria-label"));

describe("DeckListFilterBar", () => {
  it("条件が無いときはボタンだけを出す", () => {
    renderBar();

    expect(screen.getByRole("button", { name: "絞り込み" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /の条件を外す$/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "すべて解除" })).toBeNull();
  });

  it("チップの列は横にだけ送れる(縦のスクロールの箱にしない)", () => {
    renderBar();

    const row = screen.getByRole("button", { name: "絞り込み" }).closest<HTMLElement>("[class*='overflow-x-auto']");
    expect(row?.className).toContain("overflow-y-hidden");
  });

  it("記録での使用は期間ごと1つのチップにし、× で期間も一緒に外す", () => {
    const onChange = renderBar({ usage: "unused", env: "m3", q: "ボム" });

    expect(chipLabels()).toEqual(["『ムニキスゼロ』で使っていないの条件を外す", "「ボム」の条件を外す"]);
    expect(screen.getByRole("button", { name: "絞り込み(2件の条件)" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "『ムニキスゼロ』で使っていないの条件を外す" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_DECK_LIST_FILTER, q: "ボム" });
  });

  it("タグは1つずつチップにし、× でそのタグだけ外す", () => {
    const onChange = renderBar({ tag: `${TAG_ACE},${TAG_MINE}` });

    expect(chipLabels()).toEqual(["プライムキャッチャーの条件を外す", "大会用の条件を外す"]);

    fireEvent.click(screen.getByRole("button", { name: "プライムキャッチャーの条件を外す" }));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_DECK_LIST_FILTER, tag: TAG_MINE });
  });

  it("条件が2つ以上なら「すべて解除」を出す", () => {
    const onChange = renderBar({ usage: "used", q: "ボム" });

    fireEvent.click(screen.getByRole("button", { name: "すべて解除" }));
    expect(onChange).toHaveBeenCalledWith(EMPTY_DECK_LIST_FILTER);
  });

  it("チップに名前を出すのに要る選択肢だけを取る(シートを開く前)", () => {
    renderBar({ usage: "used", env: "m3" });
    expect(optionsCalls[0]).toMatchObject({ enabled: false, needEnvironments: true, needMarks: false, needTags: false });

    cleanup();
    optionsCalls.length = 0;
    renderBar({ tag: TAG_MINE });
    expect(optionsCalls[0]).toMatchObject({ enabled: false, needEnvironments: false, needTags: true });
  });
});

describe("DeckListFilterSheet", () => {
  it("選んだだけでは反映せず、「この条件で表示」で渡す", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.click(chip(dialog, "使ったデッキ"));
    fireEvent.click(chip(dialog, "大会用"));
    fireEvent.change(within(dialog).getByRole("textbox", { name: "キーワード" }), {
      target: { value: "  サーナイト　ex " },
    });
    expect(onChange).not.toHaveBeenCalled();

    apply(dialog);
    expect(onChange).toHaveBeenCalledWith({
      ...EMPTY_DECK_LIST_FILTER,
      usage: "used",
      tag: TAG_MINE,
      q: "サーナイト ex",
    });
  });

  it("選択肢のチップ(記録での使用・期間の選び方・タグ)は中央に寄せて並べる", async () => {
    renderBar();
    const dialog = await openSheet();

    for (const name of ["使ったデッキ", "月別", "レギュレーションマーク", "大会用"]) {
      expect(chip(dialog, name).parentElement?.className, name).toContain("justify-center");
    }
  });

  it("期間だけを選ぶと「使ったデッキ」になる", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.click(chip(dialog, "月別"));
    expect(chip(dialog, "使ったデッキ").getAttribute("aria-pressed")).toBe("true");

    apply(dialog);
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_DECK_LIST_FILTER, usage: "used", month: currentYearMonth() });
  });

  it("「使っていないデッキ」を選んでから期間を選んでも、使っていないのまま", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.click(chip(dialog, "使っていないデッキ"));
    fireEvent.click(chip(dialog, "対戦環境"));

    apply(dialog);
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_DECK_LIST_FILTER, usage: "unused", env: "m3" });
  });

  it("記録での使用をもう一度押して外すと、期間も外れる", async () => {
    const onChange = renderBar({ usage: "used", year: "2026", q: "ボム" });
    const dialog = await openSheet();

    expect(chip(dialog, "年別").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(chip(dialog, "使ったデッキ"));
    expect(chip(dialog, "指定なし").getAttribute("aria-pressed")).toBe("true");

    apply(dialog);
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_DECK_LIST_FILTER, q: "ボム" });
  });

  it("期間を「指定なし」に戻しても、記録での使用は残る", async () => {
    const onChange = renderBar({ usage: "unused", year: "2026" });
    const dialog = await openSheet();

    fireEvent.click(chip(dialog, "指定なし"));

    apply(dialog);
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_DECK_LIST_FILTER, usage: "unused" });
  });

  it("「条件をクリア」は下書きだけを空にする", async () => {
    const onChange = renderBar({ usage: "used", tag: TAG_ACE, q: "ボム" });
    const dialog = await openSheet();

    fireEvent.click(within(dialog).getByRole("button", { name: "条件をクリア" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(chip(dialog, "使ったデッキ").getAttribute("aria-pressed")).toBe("false");
    expect(chip(dialog, "プライムキャッチャー").getAttribute("aria-pressed")).toBe("false");

    apply(dialog);
    expect(onChange).toHaveBeenCalledWith(EMPTY_DECK_LIST_FILTER);
  });

  it("語が多すぎるキーワードでは表示させない", async () => {
    const onChange = renderBar();
    const dialog = await openSheet();

    fireEvent.change(within(dialog).getByRole("textbox", { name: "キーワード" }), {
      target: { value: "a b c d e f" },
    });

    const button = within(dialog).getByRole("button", { name: "この条件で表示" });
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(true));
    fireEvent.click(button);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("開き直すと、適用しなかった選択は残らない", async () => {
    renderBar({ usage: "used" });
    let dialog = await openSheet();
    fireEvent.click(chip(dialog, "大会用"));
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    dialog = await openSheet();
    expect(chip(dialog, "大会用").getAttribute("aria-pressed")).toBe("false");
    expect(chip(dialog, "使ったデッキ").getAttribute("aria-pressed")).toBe("true");
  });
});

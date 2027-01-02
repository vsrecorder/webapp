// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import DeckVersionPanel from "@app/components/organisms/Deck/DeckVersionPanel";

import { DeckCodeType } from "@app/types/deck_code";
import { DeckCodeUsageStatType } from "@app/types/deck_usage_stat";

const usage = vi.hoisted(() => ({
  current: { stat: undefined, isLoading: false } as {
    stat: unknown;
    isLoading: boolean;
  },
}));

vi.mock("@app/hooks/useDeckCodeUsage", () => ({
  useDeckCodeUsage: () => usage.current,
}));
vi.mock("@app/hooks/useTagResolver", () => ({
  useTagResolver: () => (tags: unknown) => tags,
}));
// ここで確かめるのは「どのバージョンの中身を出しているか」。画像・カードの取得は外し、
// 受け取ったデッキコードだけを出す
vi.mock("@app/components/atoms/ZoomableDeckImage", () => ({
  default: ({ code }: { code: string }) => <div>画像:{code}</div>,
}));
vi.mock("@app/components/atoms/CopyableDeckCode", () => ({
  default: ({ code }: { code: string }) => <div>コード:{code}</div>,
}));
vi.mock("@app/components/organisms/Deck/DeckCardDetailRow", () => ({
  default: ({ code }: { code: string }) => <div>カード:{code}</div>,
  DeckCardDetailRowSkeleton: () => null,
}));
vi.mock("@app/components/organisms/Deck/DeckCardDiff", () => ({
  default: ({ current_code, previous_code }: { current_code: string; previous_code: string }) => (
    <div>
      差分:{previous_code}→{current_code}
    </div>
  ),
}));
vi.mock("@app/components/molecules/TagChips", () => ({
  default: ({ tags }: { tags: { name: string }[] }) => (
    <div>タグ:{tags.map((tag) => tag.name).join(",")}</div>
  ),
}));

const version = (id: string, code: string, extra: Partial<DeckCodeType> = {}): DeckCodeType => ({
  id,
  created_at: new Date("2026-12-01T12:00:00+09:00"),
  user_id: "u1",
  deck_id: "d1",
  code,
  private_code_flg: false,
  memo: "",
  tags: [],
  pokemon_sprites: [],
  ...extra,
});

// 新しい順(Ver.3 → Ver.1)
const V3 = version("c3", "code-3", { memo: "3枚目のメモ" });
const V2 = version("c2", "code-2", {
  tags: [{ id: "t1", name: "大会用" }] as unknown as DeckCodeType["tags"],
});
const V1 = version("c1", "code-1");
const ALL = [V3, V2, V1];

const stat = (
  items: { id: string; wins: number; losses: number }[],
): DeckCodeUsageStatType => ({
  user_id: "u1",
  deck_id: "d1",
  unassigned_count: 0,
  deck_codes: items.map(({ id, wins, losses }) => ({
    deck_code_id: id,
    count: wins + losses,
    wins,
    losses,
    draws: 0,
    win_rate: wins / (wins + losses),
  })),
});

function renderPanel(props: Partial<React.ComponentProps<typeof DeckVersionPanel>> = {}) {
  return render(
    <DeckVersionPanel
      deckId="d1"
      deckSprites={[]}
      latest={V3}
      deckcodes={ALL}
      userId="u1"
      isArchived={false}
      {...props}
    />,
  );
}

const CREATE = "このバージョンから新しく作成";
const chip = (name: RegExp) => screen.getByRole("button", { name });

afterEach(() => {
  cleanup();
  usage.current = { stat: undefined, isLoading: false };
});

describe("DeckVersionPanel", () => {
  it("開いたときは最新バージョンの中身を出し、1つ前からの差分を添える", () => {
    renderPanel();

    expect(screen.getByText("3バージョン")).toBeTruthy();
    expect(chip(/Ver\.3/).getAttribute("aria-pressed")).toBe("true");
    expect(chip(/Ver\.3/).textContent).toContain("最新");
    expect(screen.getByText("画像:code-3")).toBeTruthy();
    expect(screen.getByText("コード:code-3")).toBeTruthy();
    expect(screen.getByText("カード:code-3")).toBeTruthy();
    expect(screen.getByText("3枚目のメモ")).toBeTruthy();
    expect(screen.getByText("Ver.2 からの変更")).toBeTruthy();
    expect(screen.getByText("差分:code-2→code-3")).toBeTruthy();
  });

  it("バージョンを選ぶと、そのバージョンの画像・コード・カード・タグ・差分に切り替わる", () => {
    renderPanel();

    fireEvent.click(chip(/Ver\.2/));

    expect(chip(/Ver\.2/).getAttribute("aria-pressed")).toBe("true");
    expect(chip(/Ver\.3/).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("画像:code-2")).toBeTruthy();
    expect(screen.getByText("カード:code-2")).toBeTruthy();
    expect(screen.getByText("タグ:大会用")).toBeTruthy();
    expect(screen.getByText("差分:code-1→code-2")).toBeTruthy();
    // 前に出していたバージョンのものは残さない
    expect(screen.queryByText("画像:code-3")).toBeNull();
    expect(screen.queryByText("3枚目のメモ")).toBeNull();
  });

  it("最初のバージョンには、差分を出さない", () => {
    renderPanel();

    fireEvent.click(chip(/Ver\.1/));

    expect(screen.getByText("画像:code-1")).toBeTruthy();
    expect(screen.queryByText(/からの変更/)).toBeNull();
  });

  it("選んだバージョンの戦績を出し、最高勝率のバージョンに印を付ける", () => {
    usage.current = {
      stat: stat([
        { id: "c3", wins: 3, losses: 3 },
        { id: "c2", wins: 6, losses: 2 },
      ]),
      isLoading: false,
    };
    renderPanel();

    expect(screen.getByText("3勝3敗")).toBeTruthy();
    expect(within(chip(/Ver\.2/)).getByLabelText("最高勝率")).toBeTruthy();
    expect(within(chip(/Ver\.3/)).queryByLabelText("最高勝率")).toBeNull();

    fireEvent.click(chip(/Ver\.2/));
    expect(screen.getByText("6勝2敗")).toBeTruthy();
    expect(screen.getByText("このバージョンの戦績・最高勝率")).toBeTruthy();

    fireEvent.click(chip(/Ver\.1/));
    expect(screen.getByText("対戦なし")).toBeTruthy();
  });

  it("バージョンの一覧が届くまでも、最新バージョンの中身は出す", () => {
    renderPanel({ deckcodes: undefined });

    expect(screen.getByText("画像:code-3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ver\./ })).toBeNull();
    expect(screen.queryByText(/バージョン$/)).toBeNull();
    expect(screen.queryByText(/からの変更/)).toBeNull();
  });

  it("選んでいたバージョンが一覧から消えたら、最新に戻る", () => {
    const { rerender } = renderPanel();
    fireEvent.click(chip(/Ver\.1/));
    expect(screen.getByText("画像:code-1")).toBeTruthy();

    rerender(
      <DeckVersionPanel
        deckId="d1"
        deckSprites={[]}
        latest={V3}
        deckcodes={[V3, V2]}
        userId="u1"
        isArchived={false}
      />,
    );

    expect(screen.getByText("画像:code-3")).toBeTruthy();
    expect(chip(/Ver\.2/).textContent).toContain("Ver.2");
    expect(screen.getByText("2バージョン")).toBeTruthy();
  });

  it("選んでいるバージョンを元に、新しいバージョンを作れる", () => {
    const onCreateVersion = vi.fn();
    renderPanel({ onCreateVersion });

    fireEvent.click(screen.getByRole("button", { name: CREATE }));
    expect(onCreateVersion).toHaveBeenLastCalledWith(V3);

    fireEvent.click(chip(/Ver\.1/));
    fireEvent.click(screen.getByRole("button", { name: CREATE }));
    expect(onCreateVersion).toHaveBeenLastCalledWith(V1);
  });

  it("アーカイブ済みのデッキでは、新しいバージョンを作る入口を出さない", () => {
    renderPanel({ isArchived: true, onCreateVersion: vi.fn() });

    expect(screen.getByText("画像:code-3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: CREATE })).toBeNull();
  });

  it("古いバージョンを選んだまま新しいバージョンを作ったら、作ったものに切り替わる", () => {
    const { rerender } = renderPanel();
    fireEvent.click(chip(/Ver\.1/));
    expect(screen.getByText("画像:code-1")).toBeTruthy();

    const V4 = version("c4", "code-4");
    rerender(
      <DeckVersionPanel
        deckId="d1"
        deckSprites={[]}
        latest={V4}
        deckcodes={[V4, ...ALL]}
        userId="u1"
        isArchived={false}
      />,
    );

    expect(screen.getByText("画像:code-4")).toBeTruthy();
    expect(chip(/Ver\.4/).getAttribute("aria-pressed")).toBe("true");
    expect(chip(/Ver\.1/).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("4バージョン")).toBeTruthy();
  });

  it("同じ最新バージョンを取り直しただけなら、選んでいるバージョンはそのまま", () => {
    const { rerender } = renderPanel();
    fireEvent.click(chip(/Ver\.1/));

    rerender(
      <DeckVersionPanel
        deckId="d1"
        deckSprites={[]}
        latest={{ ...V3 }}
        deckcodes={[{ ...V3 }, V2, V1]}
        userId="u1"
        isArchived={false}
      />,
    );

    expect(screen.getByText("画像:code-1")).toBeTruthy();
  });

  it("バージョンの無いデッキでは、最初のバージョンを作る案内を出す", () => {
    const onCreateVersion = vi.fn();
    renderPanel({ latest: null, deckcodes: [], onCreateVersion });

    fireEvent.click(screen.getByText("デッキのバージョンを作成しよう"));
    expect(onCreateVersion).toHaveBeenCalledTimes(1);
    // 元にするバージョンは無い(押したときのイベントなどを渡さない)
    expect(onCreateVersion).toHaveBeenCalledWith();
    expect(screen.queryByRole("button", { name: CREATE })).toBeNull();
    expect(screen.queryByRole("button", { name: /Ver\./ })).toBeNull();
  });

  it("アーカイブ済みでバージョンの無いデッキでは、作れない旨だけを出す", () => {
    renderPanel({ latest: null, deckcodes: [], isArchived: true, onCreateVersion: vi.fn() });

    expect(screen.getByText("バージョンがありません")).toBeTruthy();
    expect(screen.queryByText("デッキのバージョンを作成しよう")).toBeNull();
  });
});

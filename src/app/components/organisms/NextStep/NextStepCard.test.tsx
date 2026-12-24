// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("@next/third-parties/google", () => ({ sendGAEvent: vi.fn() }));
vi.mock("@app/utils/dailyActivity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@app/utils/dailyActivity")>()),
  sendDailyActivity: vi.fn(async () => {}),
}));
// 類似デッキのシートは、開いたかとデッキコードだけ分かるようにする
vi.mock("@app/components/organisms/Deck/Modal/DisplaySimilarDecksModal", () => ({
  default: ({ isOpen, code }: { isOpen: boolean; code: string | null }) =>
    isOpen ? <div>類似デッキのシート {code}</div> : null,
}));

import { sendGAEvent } from "@next/third-parties/google";

import { LabArchetypeType, NextStepDeckType } from "@app/types/next_step";
import { WeeklyDeckUsageStatType } from "@app/types/weekly_deck_usage_stat";
import { sendDailyActivity } from "@app/utils/dailyActivity";
import { NextStepSummary } from "@app/utils/nextStep";
import { nextStepView } from "@app/utils/nextStepView";

import NextStepCard, { NextStepCardSkeleton } from "./NextStepCard";

const summary: NextStepSummary = {
  eligible: true,
  wins: 1,
  losses: 2,
  opponents: [
    {
      key: "s:0282",
      name: "サーナイトex",
      sprites: [{ id: "0282", position: 1 }],
      losses: 1,
    },
    { key: "n:よく分からないデッキ", name: "よく分からないデッキ", sprites: [], losses: 1 },
  ],
  lastLostMatchId: "m3",
  nextTry: null,
};

const deck: NextStepDeckType = {
  name: "リザードンex",
  pokemon_sprites: [{ id: "0006", position: 1 }],
  code: "abcdef-ghijkl-mnopqr",
};

const archetypes: LabArchetypeType[] = [
  { id: "gardevoir-ex", name: "サーナイトex", sprites: ["0282"], variants: [] },
];

function usageRow(fingerprint: string, count: number, usageRate: number) {
  return {
    fingerprint,
    count,
    usage_rate: usageRate,
    wins: 0,
    losses: 0,
    win_rate: 0.5,
    pokemon_sprites: fingerprint.split(",").map((id, index) => ({ id, position: index + 1 })),
  };
}

const envStat = {
  week: "2026-12-14",
  week_start: "2026-12-14",
  week_end: "2026-12-20",
  grouping: "exact",
  total_votes: 100,
  contributor_count: 30,
  decks: [usageRow("0887", 20, 0.2), usageRow("0282", 12, 0.123)],
} as WeeklyDeckUsageStatType;

const material = { summary, deck, archetypes, envStat };

type Overrides = Partial<Parameters<typeof nextStepView>[0]>;

function renderCard(overrides: Overrides = {}) {
  const props = { onWriteNextTry: vi.fn(), onDismiss: vi.fn() };
  render(<NextStepCard view={nextStepView({ ...material, ...overrides })} {...props} />);
  return props;
}

describe("NextStepCard", () => {
  afterEach(() => {
    cleanup();
    vi.mocked(sendGAEvent).mockClear();
    vi.mocked(sendDailyActivity).mockClear();
  });

  it("見出しは「次に向けて」。「負け越し」とは書かない", () => {
    renderCard();

    expect(screen.getByText("次に向けて")).toBeTruthy();
    expect(document.body.textContent).not.toContain("負け越");
  });

  it("負けた相手に、環境での順位・使用率と入賞デッキへのリンクを添える", () => {
    renderCard();

    const section = screen.getByRole("region", { name: "負けた相手のデッキ" });
    const rows = within(section).getAllByRole("listitem");
    expect(rows).toHaveLength(2);

    expect(rows[0].textContent).toContain("サーナイトex");
    expect(rows[0].textContent).toContain("環境で2番目に多い(使用率 12.3%)");
    const link = within(rows[0]).getByRole("link", { name: /入賞デッキ/ });
    expect(link.getAttribute("href")).toBe("https://lab.vsrecorder.mobi/archetypes/gardevoir-ex");
    expect(link.getAttribute("target")).toBe("_blank");

    // 種類に当てられない相手・環境に載っていない相手には、どちらも添えない
    expect(rows[1].textContent).toBe("よく分からないデッキ");
    expect(within(rows[1]).queryByRole("link")).toBeNull();
  });

  it("環境のデータがまだ無くても、相手は並べる", () => {
    renderCard({ envStat: undefined });

    const section = screen.getByRole("region", { name: "負けた相手のデッキ" });
    expect(section.textContent).toContain("サーナイトex");
    expect(section.textContent).not.toContain("環境で");
  });

  it("「入賞デッキと比べる」で、使用デッキのコードで類似デッキのシートを開く", () => {
    renderCard();

    expect(screen.queryByText(/類似デッキのシート/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "入賞デッキと比べる" }));

    expect(screen.getByText("類似デッキのシート abcdef-ghijkl-mnopqr")).toBeTruthy();
    expect(sendGAEvent).toHaveBeenLastCalledWith(
      "event",
      "next_step_card_action",
      expect.objectContaining({ action: "compare" }),
    );
  });

  it("デッキコードが無い・デッキが未登録なら、自分のデッキの段を出さない", () => {
    renderCard({ deck: { ...deck, code: null } });
    expect(screen.queryByRole("region", { name: "自分のデッキ" })).toBeNull();
    cleanup();

    renderCard({ deck: null });
    expect(screen.queryByRole("region", { name: "自分のデッキ" })).toBeNull();
    // デッキが無いと次の記録で出せないので、そうは書かない
    expect(screen.getByRole("region", { name: "次に試すこと" }).textContent).toContain(
      "あとから見返せます",
    );
  });

  it("「次に試すことを書く」で、最後に負けた対戦を渡す", () => {
    const props = renderCard();

    fireEvent.click(screen.getByRole("button", { name: "次に試すことを書く" }));

    expect(props.onWriteNextTry).toHaveBeenCalledWith("m3");
    expect(sendDailyActivity).toHaveBeenLastCalledWith(["next_step_action"]);
  });

  it("もう書いてあれば、その1行を出してボタンは出さない", () => {
    renderCard({ summary: { ...summary, nextTry: "先にボスを使う" } });

    const section = screen.getByRole("region", { name: "次に試すこと" });
    expect(section.textContent).toContain("先にボスを使う");
    expect(section.textContent).toContain("同じデッキで次に記録するときに表示します");
    expect(screen.queryByRole("button", { name: "次に試すことを書く" })).toBeNull();
  });

  it("挙げられる相手がいなければ、負けた相手の段を出さない", () => {
    renderCard({ summary: { ...summary, opponents: [] } });

    expect(screen.queryByRole("region", { name: "負けた相手のデッキ" })).toBeNull();
    expect(screen.getByRole("button", { name: "次に試すことを書く" })).toBeTruthy();
  });

  it("表示を1回だけ数える", () => {
    renderCard();

    const impressions = vi
      .mocked(sendGAEvent)
      .mock.calls.filter((call) => call[1] === "next_step_card_impression");
    expect(impressions).toHaveLength(1);
    expect(impressions[0][2]).toEqual({
      opponents: 2,
      lab_linked: 1,
      has_deck_code: true,
      has_next_try: false,
    });
    expect(sendDailyActivity).toHaveBeenCalledWith(["next_step_card"]);
  });

  it("× で閉じる", () => {
    const props = renderCard();

    fireEvent.click(screen.getByRole("button", { name: "この案内を閉じる" }));

    expect(props.onDismiss).toHaveBeenCalledTimes(1);
    expect(sendGAEvent).toHaveBeenLastCalledWith(
      "event",
      "next_step_card_dismiss",
      expect.any(Object),
    );
  });

  // 高さが中身で決まるので、骨格にも同じ文・同じボタンを見えない形で敷く
  it("骨格は、実体と同じ中身を見えない形で敷く。計測は送らず、押せるものを置かない", () => {
    const view = nextStepView({ ...material, summary: { ...summary, nextTry: "先にボスを使う" } });
    const { container } = render(<NextStepCardSkeleton view={view} />);

    expect(screen.getByText("次に向けて")).toBeTruthy();
    for (const text of ["サーナイトex", "環境で2番目に多い", "リザードンex", "先にボスを使う"]) {
      expect(screen.getByText(text).className).toContain("invisible");
    }
    expect(container.querySelector("[aria-hidden=true]")?.textContent).toContain("入賞デッキ");

    expect(container.querySelectorAll("a, button:not([disabled])")).toHaveLength(0);
    expect(sendGAEvent).not.toHaveBeenCalled();
    expect(sendDailyActivity).not.toHaveBeenCalled();
  });
});

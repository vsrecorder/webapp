// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import EnvironmentReturnModal, {
  matchupVerdict,
} from "@app/components/organisms/Record/Modal/EnvironmentReturnModal";
import { OpponentMatchup } from "@app/utils/deckMatchup";

afterEach(() => {
  cleanup();
});

const matchup = (m: Partial<OpponentMatchup>): OpponentMatchup => ({
  count: 3,
  wins: 2,
  losses: 1,
  draws: 0,
  winRate: 2 / 3,
  winStreak: null,
  environmentTitle: "現環境",
  ...m,
});

const renderModal = (m: OpponentMatchup) =>
  render(
    <EnvironmentReturnModal
      isOpen
      savedLabel="対戦結果を追加しました"
      opponentName="リザードンex"
      opponentSprites={[]}
      matchup={m}
      victory
      primaryCta={{ label: "閉じる", onPress: vi.fn() }}
    />,
  );

describe("EnvironmentReturnModal", () => {
  it("現在の環境での、使用デッキ対この相手の勝率と戦績を出す", () => {
    renderModal(matchup({}));

    const text = document.body.textContent ?? "";
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(text).toContain("現在の対戦環境「現環境」");
    expect(text).toContain("66.7%");
    expect(text).toContain("2勝1敗");
    expect(text).toContain("3戦");
    expect(text).not.toContain("分");
  });

  it("引き分けがあれば戦績に添え、引き分けだけなら勝率は「—」", () => {
    renderModal(matchup({ count: 2, wins: 0, losses: 0, draws: 2, winRate: null }));

    const text = document.body.textContent ?? "";
    expect(text).toContain("0勝0敗2分");
    expect(text).toContain("—");
    expect(text).not.toContain("%");
  });
});

describe("連勝中の表示", () => {
  it("今の1戦で勝ち、2連勝以上なら「〇連勝中！」を出す", () => {
    renderModal(matchup({ count: 4, wins: 3, losses: 1, winRate: 0.75, winStreak: 3 }));

    const text = document.body.textContent ?? "";
    expect(text).toContain("この相手に3連勝中！");
    expect(text).toContain("勝ち越しています。");
    expect(text).toContain("🔥");
  });

  it("1勝だけ・数えられないときは出さない", () => {
    renderModal(matchup({ winStreak: 1 }));
    expect(document.body.textContent).not.toContain("連勝中");
    cleanup();

    renderModal(matchup({ winStreak: null }));
    expect(document.body.textContent).not.toContain("連勝中");
  });
});

describe("matchupVerdict", () => {
  it("連勝中は1行目に連勝数、2行目に通算の様子を添える", () => {
    expect(matchupVerdict({ count: 3, wins: 3, losses: 0, winRate: 1, winStreak: 3 }, true)).toBe(
      "この相手に3連勝中！\nまだ負けなし！",
    );
    expect(
      matchupVerdict({ count: 6, wins: 2, losses: 4, winRate: 1 / 3, winStreak: 2 }, true),
    ).toBe("この相手に2連勝中！\n負け越しから巻き返し中！");
  });

  it("負け・引き分けの1戦では連勝の数え上げがあっても出さない", () => {
    expect(
      matchupVerdict({ count: 3, wins: 2, losses: 1, winRate: 2 / 3, winStreak: 2 }, false),
    ).not.toContain("連勝");
    expect(
      matchupVerdict({ count: 3, wins: 2, losses: 0, winRate: 1, winStreak: 2 }, false, true),
    ).not.toContain("連勝");
  });

  it("勝ち: 初対戦・初勝利・負けなし・勝ち越し・負け越しで言い分ける", () => {
    expect(matchupVerdict({ count: 1, wins: 1, losses: 0, winRate: 1, winStreak: null }, true)).toBe(
      "初めての相手に勝てました！",
    );
    expect(matchupVerdict({ count: 3, wins: 1, losses: 2, winRate: 1 / 3, winStreak: null }, true)).toBe(
      "この相手に初勝利！",
    );
    expect(matchupVerdict({ count: 3, wins: 3, losses: 0, winRate: 1, winStreak: null }, true)).toBe(
      "この相手にまだ負けなし！",
    );
    expect(matchupVerdict({ count: 3, wins: 2, losses: 1, winRate: 2 / 3, winStreak: null }, true)).toBe(
      "この相手に勝ち越しています！",
    );
    expect(matchupVerdict({ count: 5, wins: 2, losses: 3, winRate: 0.4, winStreak: null }, true)).toBe(
      "手強い相手から1勝をもぎ取りました！",
    );
  });

  it("負け: 煽らずに健闘を肯定する", () => {
    expect(matchupVerdict({ count: 1, wins: 0, losses: 1, winRate: 0, winStreak: null }, false)).toBe(
      "初めての相手。よく戦いました。",
    );
    expect(matchupVerdict({ count: 2, wins: 0, losses: 2, winRate: 0, winStreak: null }, false)).toContain(
      "次の1勝を目指しましょう",
    );
    expect(matchupVerdict({ count: 4, wins: 3, losses: 1, winRate: 0.75, winStreak: null }, false)).toContain(
      "勝ち越している相手",
    );
    expect(matchupVerdict({ count: 4, wins: 1, losses: 3, winRate: 0.25, winStreak: null }, false)).toBe(
      "手強い相手でした。よく戦いました。",
    );
  });

  it("引き分けは勝敗より優先する", () => {
    expect(matchupVerdict({ count: 1, wins: 0, losses: 0, winRate: null, winStreak: null }, false, true)).toContain(
      "引き分け",
    );
  });
});

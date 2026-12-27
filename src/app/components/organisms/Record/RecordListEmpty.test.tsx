// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import RecordListEmpty, {
  recordListEmptyHref,
  recordListEmptyMode,
} from "@app/components/organisms/Record/RecordListEmpty";
import { RECORDS_TABS } from "@app/utils/recordListPrefs";

afterEach(cleanup);

const DECK_ID = "01KZKVG63TFW67C1183XVVGV3K";

// その文字のリンクの行き先。HeroUI の Button(as={Link}) は role="button" の <a> になるので、
// role では引かず、文字から <a> をたどる
function anchorOf(name: string): HTMLAnchorElement | null {
  // 手順の見出しとボタンが同じ文字のことがある(「記録を作成する」)ので、<a> の中のものを選ぶ
  for (const element of screen.queryAllByText(name)) {
    const anchor = element.closest("a");
    if (anchor) return anchor;
  }
  return null;
}

function primaryHref(name: string): string | null {
  return anchorOf(name)?.getAttribute("href") ?? null;
}

describe("どの0件か", () => {
  it("デッキで絞っていない「すべて」は、記録が1件も無い人", () => {
    expect(recordListEmptyMode("all", "")).toBe("first");
  });

  it("種別のタブは、その種別だけが0件", () => {
    expect(recordListEmptyMode("official", "")).toBe("tab");
    expect(recordListEmptyMode("tonamel", "")).toBe("tab");
    expect(recordListEmptyMode("unofficial", "")).toBe("tab");
  });

  it("デッキの中なら、どのタブでもデッキの0件", () => {
    for (const tab of RECORDS_TABS) expect(recordListEmptyMode(tab, DECK_ID)).toBe("deck");
  });
});

describe("押した先", () => {
  it("記録が1件も無い人は、クイック記録へ", () => {
    expect(recordListEmptyHref("all", "")).toBe("/records/quick");
  });

  it("種別のタブは、その種別の作成画面へ", () => {
    expect(recordListEmptyHref("tonamel", "")).toBe("/records/create?event_type=tonamel");
  });

  it("デッキの中では、そのデッキを選んだ状態で進む", () => {
    // 「すべて」はクイック記録へ(記録のある人は、そこから通常の作成画面へ送られる)
    expect(recordListEmptyHref("all", DECK_ID)).toBe(`/records/quick?deck_id=${DECK_ID}`);
    expect(recordListEmptyHref("official", DECK_ID)).toBe(
      `/records/create?event_type=official&deck_id=${DECK_ID}`,
    );
  });
});

describe("記録が1件も無い人への案内", () => {
  it("クイック記録を主のボタンにし、デッキの登録を手順に出さない", () => {
    render(<RecordListEmpty eventType="all" />);

    expect(primaryHref("10秒で1戦を記録する")).toBe("/records/quick");
    expect(screen.getByText("まず1戦を記録する")).toBeTruthy();
    expect(screen.queryByText("デッキを登録する")).toBeNull();
    expect(anchorOf("デッキページ")).toBeNull();
  });

  it("イベントを選んで記録する道も残す", () => {
    render(<RecordListEmpty eventType="all" />);

    expect(primaryHref("イベントを選んで記録する")).toBe("/records/create?event_type=official");
  });
});

describe("種別のタブが0件のときの案内", () => {
  it("その種別の作成画面へ進め、デッキの登録は任意として添える", () => {
    render(<RecordListEmpty eventType="unofficial" />);

    expect(primaryHref("記録を作成する")).toBe("/records/create?event_type=unofficial");
    expect(screen.getByText("使用デッキも残すなら")).toBeTruthy();
    expect(primaryHref("デッキページ")).toBe("/decks");
    // 記録が1件も無い人向けの案内は出さない(ほかの種別には記録があるかもしれない)
    expect(anchorOf("10秒で1戦を記録する")).toBeNull();
    expect(anchorOf("イベントを選んで記録する")).toBeNull();
  });
});

describe("デッキの中で0件のときの案内", () => {
  it("手順を出さず、そのデッキで作成するボタンだけにする", () => {
    render(<RecordListEmpty eventType="all" deckId={DECK_ID} />);

    expect(primaryHref("このデッキで記録を作成する")).toBe(`/records/quick?deck_id=${DECK_ID}`);
    expect(screen.queryByText("記録の作成方法")).toBeNull();
    expect(anchorOf("デッキページ")).toBeNull();
  });
});

describe("骨格", () => {
  it("どの形でも、実体と同じ中身を敷く(高さをそろえるため)", () => {
    for (const deckId of ["", DECK_ID]) {
      for (const tab of RECORDS_TABS) {
        const real = render(<RecordListEmpty eventType={tab} deckId={deckId} />).container.textContent;
        cleanup();
        const skeleton = render(<RecordListEmpty eventType={tab} deckId={deckId} skeleton />);
        expect(skeleton.container.textContent).toBe(real);
        // 骨格の中のリンクは触れない(inert の中にある)
        for (const link of skeleton.container.querySelectorAll("a")) {
          expect(link.closest("[inert]")).not.toBeNull();
        }
        cleanup();
      }
    }
  });
});

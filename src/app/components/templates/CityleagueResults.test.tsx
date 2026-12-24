// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TemplateCityleagueResults from "@app/components/templates/CityleagueResults";
import { CityleagueListInitialData } from "@app/utils/cityleagueListServer";

vi.mock("@app/components/atoms/Floating/ScrollUpFloating", () => ({ default: () => null }));
vi.mock("@app/components/organisms/Cityleague/CityleagueResults", () => ({
  default: ({
    league_type,
    initial,
    scheduleContext,
  }: {
    league_type: number;
    initial?: unknown;
    scheduleContext?: unknown;
  }) => (
    <div data-testid="list">
      {`${league_type}:${initial ? "initialあり" : "initialなし"}:${scheduleContext ? "日程あり" : "日程なし"}`}
    </div>
  ),
}));

const INITIAL = { results: [] } as unknown as CityleagueListInitialData;
const lists = () => screen.getAllByTestId("list").map((e) => e.textContent);
const selectedTab = () => document.querySelector("[role=tab][aria-selected=true]")?.textContent;

// HeroUI の Tabs が使う。jsdom には無い
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  document.cookie = "cityleagueResultsSelectedTab=; path=/; max-age=0";
});

describe("シティリーグ結果一覧の最初のタブ", () => {
  it("使い回された古い描画で開いても、いま選んでいるタブを出す", () => {
    document.cookie = "cityleagueResultsSelectedTab=league_type_3; path=/";
    render(<TemplateCityleagueResults initial={INITIAL} initialTab="league_type_1" />);

    expect(selectedTab()).toBe("シニアリーグ");
    // サーバの1ページ目はオープンリーグのぶんなので、シニアには渡さない。日程は共通なので渡す
    expect(lists()).toEqual(["3:initialなし:日程あり"]);
  });

  it("サーバのタブと同じなら、サーバの1ページ目をそのまま使う", () => {
    document.cookie = "cityleagueResultsSelectedTab=league_type_3; path=/";
    render(<TemplateCityleagueResults initial={INITIAL} initialTab="league_type_3" />);

    expect(lists()).toEqual(["3:initialあり:日程あり"]);
  });

  it("覚えているタブが無ければオープンリーグ", () => {
    render(<TemplateCityleagueResults initial={INITIAL} initialTab="league_type_1" />);

    expect(selectedTab()).toBe("オープンリーグ");
  });

  it("ハイドレーションではサーバ描画と同じタブから始め、食い違わない", async () => {
    const element = <TemplateCityleagueResults initial={INITIAL} initialTab="league_type_3" />;
    document.cookie = "cityleagueResultsSelectedTab=league_type_3; path=/";
    const root = document.createElement("div");
    document.body.append(root);
    root.innerHTML = renderToString(element);

    const onRecoverableError = vi.fn();
    const app = await act(async () => hydrateRoot(root, element, { onRecoverableError }));

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(lists()).toEqual(["3:initialあり:日程あり"]);
    await act(async () => app.unmount());
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TagSelectorAccordion from "@app/components/organisms/Tag/TagSelectorAccordion";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json([])),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAccordion(keepsModalSize?: boolean) {
  const { container } = render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <TagSelectorAccordion
        selectedTagIds={[]}
        onChange={() => {}}
        keepsModalSize={keepsModalSize}
      />
    </SWRConfig>,
  );
  expect(screen.getByRole("button", { name: /タグを付ける/ })).toBeTruthy();
  return container.firstElementChild!;
}

// jsdom は配置を計算しないので、場所の取り方だけを見る(開閉中の大きさは実際の画面で測った)
describe("TagSelectorAccordion の keepsModalSize", () => {
  it("付けると、場所を閉じた見出しのぶんに固定し、開いた中身をはみ出させる", () => {
    const box = renderAccordion(true);

    expect(box.classList.contains("h-8")).toBe(true);
    // 本文(flex の縦並び)に縮められない。はみ出したぶんを切らない
    expect(box.classList.contains("shrink-0")).toBe(true);
    expect(box.className).not.toMatch(/overflow/);
  });

  it("付けなければ、開いたぶんだけ場所を取る", () => {
    expect(renderAccordion().classList.contains("h-8")).toBe(false);
  });
});

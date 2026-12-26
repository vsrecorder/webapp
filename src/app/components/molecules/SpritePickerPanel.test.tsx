// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { afterEach, expect, it, vi } from "vitest";

import SpritePickerPanel from "@app/components/molecules/SpritePickerPanel";

globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;
Element.prototype.scrollTo ??= () => {};

afterEach(() => {
  vi.unstubAllGlobals();
});

it("ポケモンの検索は、ひらがな・カタカナ、全角・半角、大文字・小文字を区別しない", async () => {
  const sprites = ["ドラパルト", "サーナイト", "ポリゴンZ"].map((name, i) => ({
    id: `000${i + 1}`,
    name,
    image_url: "",
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(sprites))),
  );
  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <SpritePickerPanel sprite1={null} sprite2={null} onSelect={vi.fn()} />
    </SWRConfig>,
  );
  const names = () => screen.queryAllByRole("listitem").map((li) => li.textContent);
  await waitFor(() => expect(names()).toHaveLength(3));

  const input = screen.getByRole("textbox", { name: "ポケモンを検索" });
  for (const [query, expected] of [
    ["ドラパ", "ドラパルト"],
    ["どらぱ", "ドラパルト"],
    ["ﾄﾞﾗﾊﾟ", "ドラパルト"],
    ["ぽりごんz", "ポリゴンZ"],
    ["Ｚ", "ポリゴンZ"],
  ]) {
    fireEvent.change(input, { target: { value: query } });
    await waitFor(() => expect(names(), query).toEqual([expected]));
  }
});

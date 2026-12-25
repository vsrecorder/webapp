// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SegmentedButtons from "@app/components/molecules/SegmentedButtons";

const OPTIONS = [
  { key: "list", label: "リスト" },
  { key: "gallery", label: "ギャラリー" },
] as const;

afterEach(cleanup);

describe("SegmentedButtons", () => {
  it("group では aria-pressed で選択中を示し、押すと onChange にキーを渡す", () => {
    const onChange = vi.fn();
    render(<SegmentedButtons options={OPTIONS} value="list" onChange={onChange} ariaLabel="表示モード" />);

    const list = screen.getByRole("button", { name: "リスト" });
    const gallery = screen.getByRole("button", { name: "ギャラリー" });
    expect(list.getAttribute("aria-pressed")).toBe("true");
    expect(gallery.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(gallery);
    expect(onChange).toHaveBeenCalledWith("gallery");
  });

  it("radiogroup では radio ロールと aria-checked を使う", () => {
    render(
      <SegmentedButtons options={OPTIONS} value="gallery" onChange={() => {}} ariaLabel="デッキの状態" role="radiogroup" />,
    );

    expect(screen.getByRole("radiogroup", { name: "デッキの状態" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "ギャラリー" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "リスト" }).getAttribute("aria-checked")).toBe("false");
  });

  it("size=lg は画面上部のタブと同じ縦幅(つまみ h-8 + 溝の p-1 = 40px)にする", () => {
    render(
      <SegmentedButtons options={OPTIONS} value="list" onChange={() => {}} ariaLabel="表示モード" size="lg" />,
    );

    expect(screen.getByRole("group", { name: "表示モード" }).className).toContain("p-1");
    expect(screen.getByRole("button", { name: "リスト" }).className).toContain("h-8");
    // 文字の大きさもタブと同じ 14px(360px 未満の端末だけ 11px)
    expect(screen.getByRole("button", { name: "リスト" }).className).toContain("min-[360px]:text-sm");
  });
});

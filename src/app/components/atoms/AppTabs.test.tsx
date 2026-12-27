// @vitest-environment jsdom
import { useState } from "react";

import { Tab } from "@heroui/react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Tabs } from "@app/components/atoms/AppTabs";

// jsdom は ResizeObserver を持たない(HeroUI の Tabs が選択中の印の位置合わせに使う)
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

afterEach(cleanup);

type Key = "a" | "b";

function Screen({ onChange }: { onChange?: (key: Key) => void }) {
  const [selected, setSelected] = useState<Key>("a");

  return (
    <>
      <Tabs
        aria-label="切り替え"
        selectedKey={selected}
        onSelectionChange={(key) => {
          onChange?.(key as Key);
          setSelected(key as Key);
        }}
      >
        <Tab key="a" title="タブA" />
        <Tab key="b" title="タブB" />
      </Tabs>
      <p>中身:{selected}</p>
    </>
  );
}

const tab = (name: string) => screen.getByRole("tab", { name });

describe("AppTabs", () => {
  it("呼び出し側の selectedKey のタブが選ばれている", () => {
    render(<Screen />);

    expect(tab("タブA").getAttribute("aria-selected")).toBe("true");
    expect(tab("タブB").getAttribute("aria-selected")).toBe("false");
  });

  it("タブを押すと、呼び出し側へ知らせて、印も中身も切り替わる", async () => {
    const onChange = vi.fn();
    render(<Screen onChange={onChange} />);

    fireEvent.click(tab("タブB"));

    await waitFor(() => expect(screen.getByText("中身:b")).toBeTruthy());
    expect(onChange).toHaveBeenCalledWith("b");
    expect(tab("タブB").getAttribute("aria-selected")).toBe("true");
    expect(tab("タブA").getAttribute("aria-selected")).toBe("false");
  });

  it("呼び出し側が選択を変えなかったときは、印は元のタブに戻る", async () => {
    // onSelectionChange を受けても selectedKey を変えない呼び出し側
    render(
      <Tabs aria-label="切り替え" selectedKey="a" onSelectionChange={() => {}}>
        <Tab key="a" title="タブA" />
        <Tab key="b" title="タブB" />
      </Tabs>,
    );

    fireEvent.click(tab("タブB"));

    await waitFor(() => expect(tab("タブA").getAttribute("aria-selected")).toBe("true"));
    expect(tab("タブB").getAttribute("aria-selected")).toBe("false");
  });
});

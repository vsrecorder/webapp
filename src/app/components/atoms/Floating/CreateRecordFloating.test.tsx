// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CreateRecordFloating from "@app/components/atoms/Floating/CreateRecordFloating";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(cleanup);

describe("CreateRecordFloating", () => {
  // アイコンだけのボタンなので、読み上げられる名前は aria-label だけ(以前は「記事を作成する」と誤っていた)
  it("読み上げ名は「記録を作成する」", () => {
    render(<CreateRecordFloating eventType="all" />);

    expect(screen.getByRole("button", { name: "記録を作成する" })).toBeTruthy();
  });
});

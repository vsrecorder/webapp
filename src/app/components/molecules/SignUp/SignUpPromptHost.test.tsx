// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import SignUpPromptHost from "@app/components/molecules/SignUp/SignUpPromptHost";

import {
  closeSignUpPrompt,
  openSignUpPrompt,
  resetSignUpPromptForTest,
} from "@app/utils/signUpPrompt";

// 登録ボタン群(Firebase を引く)は、ここでは置かれたことだけを見る
vi.mock("@app/components/molecules/SignIn/LazySocialSignIn", () => ({
  default: ({ mode }: { mode?: string }) => <div data-testid="social-sign-in" data-mode={mode} />,
  preloadSocialSignIn: () => {},
}));

afterEach(() => {
  cleanup();
  resetSignUpPromptForTest();
});

const INTRO = /登録が済むとこのページに戻ります/;

describe("SignUpPromptHost", () => {
  it("開かれるまでは何も出さない", () => {
    render(<SignUpPromptHost iconUrl="/icon.png" isDevEnv={false} />);

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("案内カードから開くと、新規登録のモーダルを出す(説明は添えない)", async () => {
    render(<SignUpPromptHost iconUrl="/icon.png" isDevEnv={false} />);

    act(() => openSignUpPrompt("cityleague_result_banner"));

    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("アカウントで新規登録")).toBeTruthy();
    expect(screen.getByTestId("social-sign-in").getAttribute("data-mode")).toBe("signup");
    expect(screen.getByRole("link", { name: "利用規約" }).getAttribute("href")).toBe("/terms");
    expect(screen.queryByText(INTRO)).toBeNull();
  });

  it("入賞デッキのモーダルから開くと、登録のあとの続きを添える", async () => {
    render(<SignUpPromptHost iconUrl="/icon.png" isDevEnv={false} />);

    act(() => openSignUpPrompt("cityleague_deck_modal"));

    expect(await screen.findByText(INTRO)).toBeTruthy();
  });

  it("置かれるより先に開かれていても、置かれた時点で開く", async () => {
    openSignUpPrompt("cityleague_result_banner");

    render(<SignUpPromptHost iconUrl="/icon.png" isDevEnv={false} />);

    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("閉じると、置き場の状態も閉じる", async () => {
    render(<SignUpPromptHost iconUrl="/icon.png" isDevEnv={false} />);
    act(() => openSignUpPrompt("cityleague_result_banner"));
    await screen.findByRole("dialog");

    act(() => closeSignUpPrompt());

    // 閉じる動きのあとに消える
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

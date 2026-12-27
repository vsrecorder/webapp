// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import GuideCta from "@app/components/organisms/Guide/GuideCta";

import { getSignUpPromptState, resetSignUpPromptForTest } from "@app/utils/signUpPrompt";

const session = vi.hoisted(() => ({ status: "unauthenticated" }));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: session.status }),
}));

const sendGAEvent = vi.hoisted(() => vi.fn());
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));

// 登録ボタン群の先読みは Firebase を引くので、ここでは読み込まない
vi.mock("@app/components/molecules/SignIn/LazySocialSignIn", () => ({
  preloadSocialSignIn: vi.fn(),
}));

afterEach(() => {
  cleanup();
  session.status = "unauthenticated";
  sendGAEvent.mockClear();
  resetSignUpPromptForTest();
});

const renderCta = () =>
  render(
    <GuideCta
      placement="guide_match-record"
      memberHref="/records/create"
      memberLabel="記録を作成する"
    />,
  );

describe("GuideCta", () => {
  it("未ログインの人には、登録の入口を出す(ログインの要るページへのリンクは出さない)", () => {
    renderCta();

    expect(screen.getByRole("region", { name: "バトレコをはじめる" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "無料ではじめる" })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("「無料ではじめる」で新規登録のモーダルを開き、どのページからかを計測に送る", () => {
    renderCta();

    fireEvent.click(screen.getByRole("button", { name: "無料ではじめる" }));

    expect(getSignUpPromptState()).toEqual({ isOpen: true, source: "guide_page" });
    expect(sendGAEvent).toHaveBeenCalledWith("event", "signup_cta_click", {
      placement: "guide_match-record",
    });
  });

  it("ログイン中の人には、登録ではなく、そのページの機能への入口を出す", () => {
    session.status = "authenticated";
    renderCta();

    expect(screen.getByRole("region", { name: "この機能を使う" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "記録を作成する" }).getAttribute("href")).toBe(
      "/records/create",
    );
    expect(screen.queryByRole("button", { name: "無料ではじめる" })).toBeNull();
  });
});

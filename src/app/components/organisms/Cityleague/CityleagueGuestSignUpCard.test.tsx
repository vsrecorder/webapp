// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import CityleagueGuestSignUpCard from "@app/components/organisms/Cityleague/CityleagueGuestSignUpCard";

import { getSignUpPromptState, resetSignUpPromptForTest } from "@app/utils/signUpPrompt";

const session = vi.hoisted(() => ({ status: "unauthenticated" }));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: session.status }),
}));

const sendGAEvent = vi.hoisted(() => vi.fn());
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));

// 登録ボタン群の先読みは Firebase を引くので、ここでは呼ばれたことだけを見る
const preloadSocialSignIn = vi.hoisted(() => vi.fn());
vi.mock("@app/components/molecules/SignIn/LazySocialSignIn", () => ({ preloadSocialSignIn }));

afterEach(() => {
  cleanup();
  session.status = "unauthenticated";
  sendGAEvent.mockClear();
  preloadSocialSignIn.mockClear();
  resetSignUpPromptForTest();
});

describe("CityleagueGuestSignUpCard", () => {
  it("未ログインの人に、何のサービスかの文と登録の入口・トップへのリンクを出す", () => {
    render(<CityleagueGuestSignUpCard />);

    expect(screen.getByRole("complementary", { name: "バトレコの紹介" })).toBeTruthy();
    expect(screen.getByText(/ポケカの対戦記録を無料で残せるサービス/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "無料ではじめる" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "バトレコについて" }).getAttribute("href")).toBe("/");
  });

  it("「無料ではじめる」で新規登録のモーダルを開き、計測を送る", () => {
    render(<CityleagueGuestSignUpCard />);

    fireEvent.click(screen.getByRole("button", { name: "無料ではじめる" }));

    expect(getSignUpPromptState()).toEqual({ isOpen: true, source: "cityleague_result_banner" });
    expect(sendGAEvent).toHaveBeenCalledWith("event", "signup_cta_click", {
      placement: "cityleague_result_banner",
    });
  });

  it("ログイン中の人には出さない", () => {
    session.status = "authenticated";
    const { container } = render(<CityleagueGuestSignUpCard />);

    expect(container.innerHTML).toBe("");
  });

  it("セッションの読み込み中にも出さない(あとから消えて下がずれないように)", () => {
    session.status = "loading";
    const { container } = render(<CityleagueGuestSignUpCard />);

    expect(container.innerHTML).toBe("");
  });
});

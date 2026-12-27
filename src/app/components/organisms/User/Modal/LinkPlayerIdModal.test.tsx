// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import LinkPlayerIdModal from "@app/components/organisms/User/Modal/LinkPlayerIdModal";

// 完了・失敗の通知(addToast)だけを差し替える。他の HeroUI の部品は本物を使う
const addToast = vi.hoisted(() => vi.fn(() => "toast-1"));
vi.mock("@heroui/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@heroui/react")>()),
  addToast,
  closeToast: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  addToast.mockClear();
});

const linked = {
  id: "01KZNTTDTF88D814T7GQHGYNTX",
  created_at: "2026-12-27T12:00:00+09:00",
  user_id: "uid",
  player_id: "1234567890",
  locked_until: "2027-01-27T12:00:00+09:00",
};

function renderModal() {
  const fetchMock = vi.fn(
    async () => new Response(JSON.stringify(linked), { status: 201, headers: { "content-type": "application/json" } }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const onLinked = vi.fn();
  render(<LinkPlayerIdModal isOpen onOpenChange={vi.fn()} onLinked={onLinked} />);
  const input = screen.getByRole("textbox") as HTMLInputElement;
  const type = (value: string) => fireEvent.change(input, { target: { value } });
  const submit = () => screen.getByRole("button", { name: "連携" }) as HTMLButtonElement;
  return { fetchMock, onLinked, input, type, submit };
}

/*
 * 連携は一度すると1ヶ月変えられない。以前は形を確かめずに登録していて、本番では有効な連携の
 * 約3%(284件中8件)が、桁の打ち間違いや別のID(バトレコのユーザID)の貼り付けだった。
 */
describe("LinkPlayerIdModal のプレイヤーIDの形の確認", () => {
  it("数字のキーボードを出す", () => {
    const { input } = renderModal();

    expect(input.getAttribute("inputmode")).toBe("numeric");
  });

  it("10桁そろうまでは連携できない(打っている途中は赤くしない)", () => {
    const { type, submit, input } = renderModal();

    type("123456789");

    expect(submit().disabled).toBe(true);
    expect(input.getAttribute("aria-invalid")).not.toBe("true");
    expect(screen.getByText(/いま9桁/)).toBeTruthy();
  });

  it("桁が多すぎたら知らせて、連携させない", () => {
    const { type, submit } = renderModal();

    type("12345678901");

    expect(submit().disabled).toBe(true);
    expect(screen.getByText("プレイヤーIDは10桁です(いま11桁)")).toBeTruthy();
  });

  it("バトレコのユーザIDのような英数字は、取り違えに触れて知らせ、連携させない", () => {
    const { type, submit } = renderModal();

    type("AbCdEfGh12345678");

    expect(submit().disabled).toBe(true);
    expect(screen.getByText(/バトレコのユーザIDとは別のものです/, { selector: "[data-slot=error-message]" })).toBeTruthy();
  });

  it("全角数字や区切りのハイフン・空白は、半角数字10桁に直して送る", async () => {
    const { type, submit, fetchMock, onLinked } = renderModal();

    type("１２３４－５６７８ ９０");

    expect(submit().disabled).toBe(false);
    fireEvent.click(submit());

    await waitFor(() => expect(onLinked).toHaveBeenCalled());
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ player_id: "1234567890" });
  });
});

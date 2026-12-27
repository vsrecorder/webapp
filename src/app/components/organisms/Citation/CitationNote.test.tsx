// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { addToast, sendGAEvent } = vi.hoisted(() => ({ addToast: vi.fn(), sendGAEvent: vi.fn() }));

vi.mock("@heroui/react", () => ({ addToast }));
vi.mock("@next/third-parties/google", () => ({ sendGAEvent }));

import CitationNote from "@app/components/organisms/Citation/CitationNote";

const TEXT =
  "出典: バトレコ「2026年11月14日のシティリーグ入賞デッキ一覧」 https://vsrecorder.mobi/cityleague_results/dates/2026-11-14";

const renderNote = () =>
  render(
    <CitationNote
      path="/cityleague_results/dates/2026-11-14"
      title="2026年11月14日のシティリーグ入賞デッキ一覧"
      placement="cityleague_date"
    />,
  );

describe("CitationNote", () => {
  const writeText = vi.fn();

  beforeEach(() => {
    vi.stubEnv("VSRECORDER_DOMAIN", "vsrecorder.mobi");
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    addToast.mockClear();
    sendGAEvent.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("出典の一行(サイト名・ページの題名・公開ドメインの URL)を文字で出す", () => {
    renderNote();

    expect(screen.getByText(TEXT)).toBeTruthy();
  });

  it("引用の条件のページへリンクする", () => {
    renderNote();

    expect(screen.getByRole("link", { name: "データの引用について" }).getAttribute("href")).toBe(
      "/citation",
    );
  });

  it("ボタンで出典の一行をコピーし、ページの種類を付けて計測する", async () => {
    renderNote();

    fireEvent.click(screen.getByRole("button", { name: "出典をコピー" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(TEXT));
    await waitFor(() =>
      expect(sendGAEvent).toHaveBeenCalledWith("event", "citation_copy", {
        placement: "cityleague_date",
      }),
    );
    expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ color: "success" }));
  });

  it("コピーできなかったときは失敗を知らせ、計測しない", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    renderNote();

    fireEvent.click(screen.getByRole("button", { name: "出典をコピー" }));

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ color: "danger" })),
    );
    expect(sendGAEvent).not.toHaveBeenCalled();
  });
});

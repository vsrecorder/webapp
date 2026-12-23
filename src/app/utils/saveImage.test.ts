// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  downloadImages,
  exceedsWebShareLimit,
  WEB_SHARE_MAX_BYTES,
  WEB_SHARE_MAX_FILES,
  type ShareImage,
} from "@app/utils/saveImage";

const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36";
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("exceedsWebShareLimit", () => {
  it("Chromium では、10枚か50MBを超えると共有できない", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID_UA);

    expect(exceedsWebShareLimit(WEB_SHARE_MAX_FILES, WEB_SHARE_MAX_BYTES)).toBe(false);
    expect(exceedsWebShareLimit(WEB_SHARE_MAX_FILES + 1, 0)).toBe(true);
    expect(exceedsWebShareLimit(1, WEB_SHARE_MAX_BYTES + 1)).toBe(true);
  });

  it("iOS では枚数で止めない", () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE_UA);

    expect(exceedsWebShareLimit(14, WEB_SHARE_MAX_BYTES + 1)).toBe(false);
  });
});

describe("downloadImages", () => {
  beforeEach(() => vi.useFakeTimers());

  it("渡した順に1枚ずつ、元のファイル名でダウンロードする", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(URL, {
        createObjectURL: vi.fn((file: File) => {
          urls.push(file.name);
          return `blob:${file.name}`;
        }),
        revokeObjectURL: vi.fn(),
      }),
    );
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });

    const names = Array.from({ length: 12 }, (_, i) => `recap_${i + 1}.png`);
    const images: ShareImage[] = names.map((filename) => ({
      filename,
      dataUrl: "",
      file: new File(["x"], filename, { type: "image/png" }),
    }));
    const done = downloadImages(images);
    await vi.runAllTimersAsync();
    await done;

    expect(clicked).toEqual(names);
    expect(urls).toEqual(names);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(12);
  });
});

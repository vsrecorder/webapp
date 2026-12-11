import { beforeEach, describe, expect, it } from "vitest";

import {
  SERVER_SNAPSHOT_FRESH_MS,
  noteServerSnapshot,
  resetServerSnapshotsForTest,
} from "@app/utils/serverSnapshot";

const NOW = Date.parse("2026-12-11T21:00:00+09:00");

beforeEach(() => {
  resetServerSnapshotsForTest();
});

describe("noteServerSnapshot", () => {
  it("サーバがたったいま取った値を初めて使うときは、取りたてと答える", () => {
    expect(noteServerSnapshot("api_tokens", NOW - 300, NOW)).toBe(true);
  });

  it("同じ時刻の値をもう一度使うとき(ルータキャッシュの使い回し)は、取りたてと答えない", () => {
    expect(noteServerSnapshot("api_tokens", NOW - 300, NOW)).toBe(true);

    // 直後でも(リンクでの遷移は 15 秒のあいだ使い回す)、時間が経ってからでも(「戻る」)
    expect(noteServerSnapshot("api_tokens", NOW - 300, NOW + 1_000)).toBe(false);
    expect(noteServerSnapshot("api_tokens", NOW - 300, NOW + 600_000)).toBe(false);
  });

  it("初めて使う値でも、取った時刻が今から離れていれば取りたてと答えない(先読みされて残っていた描画結果)", () => {
    expect(noteServerSnapshot("api_tokens", NOW - SERVER_SNAPSHOT_FRESH_MS - 1, NOW)).toBe(false);
    expect(noteServerSnapshot("api_tokens", NOW - SERVER_SNAPSHOT_FRESH_MS, NOW)).toBe(true);
  });

  it("ブラウザの時計が大きくずれている端末では、いつも取りたてと答えない(これまでどおり取り直す)", () => {
    // 時計が進んでいる
    expect(noteServerSnapshot("api_tokens", NOW, NOW + 3_600_000)).toBe(false);
    // 時計が遅れている(取った時刻が未来に見える)
    expect(noteServerSnapshot("api_tokens", NOW + 1, NOW - 3_600_000)).toBe(false);
  });

  it("時刻が分からないときは、取りたてと答えない", () => {
    expect(noteServerSnapshot("api_tokens", null, NOW)).toBe(false);
    expect(noteServerSnapshot("api_tokens", undefined, NOW)).toBe(false);
    expect(noteServerSnapshot("api_tokens", Number.NaN, NOW)).toBe(false);
  });

  it("取りたてでないと答えた値も、使ったものとして覚える", () => {
    // 古い値として使ったあと、時計が直っても、同じ値は取りたてにならない
    expect(noteServerSnapshot("api_tokens", NOW, NOW + 3_600_000)).toBe(false);
    expect(noteServerSnapshot("api_tokens", NOW, NOW + 100)).toBe(false);
  });

  it("別の値(key)とは混ざらない", () => {
    expect(noteServerSnapshot("api_tokens", NOW, NOW)).toBe(true);
    expect(noteServerSnapshot("other", NOW, NOW)).toBe(true);
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MATCH_DRAFTS_KEY,
  MATCH_EDIT_DRAFTS_KEY,
  clearMatchDrafts,
  emptyMatchForm,
  matchFormKey,
  readMatchDraft,
  readMatchEditDraft,
  removeMatchDraft,
  removeMatchEditDraft,
  saveMatchDraft,
  saveMatchEditDraft,
} from "@app/utils/matchDraft";

const withMemo = (memo: string) => ({ ...emptyMatchForm(), memo });
const DAY = 24 * 60 * 60 * 1000;

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
});

describe("matchDraft", () => {
  it("記録ごとに残し、読み出せる", () => {
    const values = {
      ...withMemo("a"),
      selectedTab: "bo3",
      tagIds: ["t1"],
      pokemonSprite1: { id: "0887", name: "ドラパルト", image_url: "" },
    };
    saveMatchDraft("r1", values);
    saveMatchDraft("r2", withMemo("b"));

    expect(readMatchDraft("r1")).toEqual(values);
    expect(readMatchDraft("r2")?.memo).toBe("b");
    expect(readMatchDraft("r3")).toBeNull();
  });

  it("タブと予選/本戦だけでは残さず、入力を消したら下書きも消える", () => {
    const stageOnly = { ...emptyMatchForm(), selectedTab: "team", qualifyingRoundFlg: true };
    saveMatchDraft("r1", stageOnly);
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();

    saveMatchDraft("r1", { ...stageOnly, memo: "a" });
    expect(readMatchDraft("r1")?.qualifyingRoundFlg).toBe(true);
    saveMatchDraft("r1", stageOnly);
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();
  });

  it("7日たった下書きは出さない", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
    saveMatchDraft("r1", withMemo("a"));

    vi.setSystemTime(Date.now() + 7 * DAY - 1);
    expect(readMatchDraft("r1")?.memo).toBe("a");
    vi.setSystemTime(Date.now() + 1);
    expect(readMatchDraft("r1")).toBeNull();
  });

  it("残すのは新しい5件まで", () => {
    vi.useFakeTimers();
    for (let i = 1; i <= 6; i++) {
      vi.setSystemTime(new Date(2026, 11, 1, 0, i));
      saveMatchDraft(`r${i}`, withMemo(`${i}`));
    }

    expect(readMatchDraft("r1")).toBeNull();
    for (let i = 2; i <= 6; i++) expect(readMatchDraft(`r${i}`)?.memo).toBe(`${i}`);
  });

  it("1件だけ消す・すべて消す", () => {
    saveMatchDraft("r1", withMemo("a"));
    saveMatchDraft("r2", withMemo("b"));

    removeMatchDraft("r1");
    expect(readMatchDraft("r1")).toBeNull();
    expect(readMatchDraft("r2")?.memo).toBe("b");

    clearMatchDrafts();
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();
  });

  it("編集の下書きは対戦ごとに持ち、書いたあとに対戦が直されていたら出さない", () => {
    const saved = withMemo("");
    const base = matchFormKey(saved);
    saveMatchEditDraft("m1", base, withMemo("a"));

    expect(readMatchEditDraft("m1", base)?.memo).toBe("a");
    expect(readMatchEditDraft("m2", base)).toBeNull();
    expect(readMatchEditDraft("m1", matchFormKey({ ...saved, opponentsDeckInfo: "x" }))).toBeNull();
    // 追加の下書きとは別に持つ
    expect(readMatchDraft("m1")).toBeNull();

    removeMatchEditDraft("m1");
    expect(window.localStorage.getItem(MATCH_EDIT_DRAFTS_KEY)).toBeNull();
  });

  it("すべて消すと、編集の下書きも消える", () => {
    saveMatchDraft("r1", withMemo("a"));
    saveMatchEditDraft("m1", "base", withMemo("b"));

    clearMatchDrafts();
    expect(window.localStorage.getItem(MATCH_DRAFTS_KEY)).toBeNull();
    expect(window.localStorage.getItem(MATCH_EDIT_DRAFTS_KEY)).toBeNull();
  });

  it("壊れたもの・形の違うものは、無いものとして扱い、上から書き直せる", () => {
    const { memo: _memo, ...lacking } = withMemo("a");
    void _memo;
    const broken = [
      "{",
      "null",
      "[]",
      JSON.stringify({ r1: null }),
      JSON.stringify({ r1: { savedAt: "x", values: withMemo("a") } }),
      JSON.stringify({ r1: { savedAt: Date.now(), values: lacking } }),
      JSON.stringify({ r1: { savedAt: Date.now(), values: { ...withMemo("a"), bo3Games: [] } } }),
      JSON.stringify({ r1: { savedAt: Date.now(), values: { ...withMemo("a"), tagIds: [1] } } }),
      JSON.stringify({ r1: { savedAt: Date.now(), values: { ...withMemo("a"), pokemonSprite1: 1 } } }),
    ];
    for (const raw of broken) {
      window.localStorage.setItem(MATCH_DRAFTS_KEY, raw);
      expect(readMatchDraft("r1"), raw).toBeNull();
      saveMatchDraft("r1", withMemo("b"));
      expect(readMatchDraft("r1")?.memo, raw).toBe("b");
    }
  });
});

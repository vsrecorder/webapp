import { describe, expect, it } from "vitest";

import { MatchGetResponseType } from "@app/types/match";

import { latestMatchStage } from "./latestMatchStage";

const match = (
  id: string,
  createdAt: string,
  stage: { q?: boolean; f?: boolean } = {},
): MatchGetResponseType =>
  ({
    id,
    created_at: createdAt as unknown as Date,
    qualifying_round_flg: stage.q ?? false,
    final_tournament_flg: stage.f ?? false,
  }) as MatchGetResponseType;

describe("latestMatchStage", () => {
  it("対戦が無いときは何も選ばない", () => {
    expect(latestMatchStage(null)).toEqual({ qualifyingRoundFlg: false, finalTournamentFlg: false });
    expect(latestMatchStage([])).toEqual({ qualifyingRoundFlg: false, finalTournamentFlg: false });
  });

  it("最後に追加した対戦の予選を引き継ぐ", () => {
    const matches = [match("1", "2026-12-12T10:00:00+09:00", { q: true })];
    expect(latestMatchStage(matches)).toEqual({ qualifyingRoundFlg: true, finalTournamentFlg: false });
  });

  it("最後に追加した対戦の本戦を引き継ぐ", () => {
    const matches = [
      match("1", "2026-12-12T10:00:00+09:00", { q: true }),
      match("2", "2026-12-12T15:00:00+09:00", { f: true }),
    ];
    expect(latestMatchStage(matches)).toEqual({ qualifyingRoundFlg: false, finalTournamentFlg: true });
  });

  it("並び順ではなく作成日時で最後の対戦を決める", () => {
    // 並べ替えや予選・本戦の区切りで、新しい対戦が先頭側に来ることがある
    const matches = [
      match("2", "2026-12-12T15:00:00+09:00", { f: true }),
      match("1", "2026-12-12T10:00:00+09:00", { q: true }),
    ];
    expect(latestMatchStage(matches)).toEqual({ qualifyingRoundFlg: false, finalTournamentFlg: true });
  });

  it("最後の対戦がどちらも選んでいなければ何も選ばない", () => {
    const matches = [
      match("1", "2026-12-12T10:00:00+09:00", { q: true }),
      match("2", "2026-12-12T11:00:00+09:00"),
    ];
    expect(latestMatchStage(matches)).toEqual({ qualifyingRoundFlg: false, finalTournamentFlg: false });
  });

  it("作成日時が同じなら一覧で後ろのものを新しいとみなす", () => {
    const matches = [
      match("1", "2026-12-12T10:00:00+09:00", { q: true }),
      match("2", "2026-12-12T10:00:00+09:00", { f: true }),
    ];
    expect(latestMatchStage(matches)).toEqual({ qualifyingRoundFlg: false, finalTournamentFlg: true });
  });

  it("作成日時が読めない対戦は最も古いものとして扱う", () => {
    const matches = [
      match("1", "2026-12-12T10:00:00+09:00", { q: true }),
      match("2", "not-a-date", { f: true }),
    ];
    expect(latestMatchStage(matches)).toEqual({ qualifyingRoundFlg: true, finalTournamentFlg: false });
  });

  it("予選と本戦の両方が立っている対戦は引き継がない", () => {
    const matches = [match("1", "2026-12-12T10:00:00+09:00", { q: true, f: true })];
    expect(latestMatchStage(matches)).toEqual({ qualifyingRoundFlg: false, finalTournamentFlg: false });
  });
});

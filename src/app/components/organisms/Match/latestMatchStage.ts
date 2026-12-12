import { MatchGetResponseType } from "@app/types/match";

export type MatchStage = {
  qualifyingRoundFlg: boolean;
  finalTournamentFlg: boolean;
};

const NO_STAGE: MatchStage = { qualifyingRoundFlg: false, finalTournamentFlg: false };

/*
 * 対戦結果を追加するフォームの「予選/本戦」の初期値。
 *
 * その記録でいちばん最後に追加した対戦と同じものを選んでおく。大会では予選を何戦か続けて
 * 記録し、そのあと本戦を続けて記録するので、毎回選び直さずに済む。
 *
 * 「最後に追加した」は一覧の並び順ではなく作成日時で決める。一覧は並べ替えられるうえ、
 * 予選・本戦の区切りごとにまとめて表示されるため、並び順の末尾が直前の1戦とは限らない。
 * 作成日時が同じ・読めないときは、一覧で後ろにあるほうを新しいとみなす。
 *
 * 対戦が無いとき、最後の対戦がどちらも選んでいないときは、何も選ばない。
 */
export function latestMatchStage(
  matches: MatchGetResponseType[] | null | undefined,
): MatchStage {
  if (!matches || matches.length === 0) return NO_STAGE;

  let latest: MatchGetResponseType | null = null;
  let latestTime = Number.NEGATIVE_INFINITY;

  for (const match of matches) {
    const time = new Date(match.created_at).getTime();
    // 読めない日時は最も古いものとして扱う(>= なので、同じ扱いのものどうしは後ろが勝つ)
    const t = Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
    if (t >= latestTime) {
      latest = match;
      latestTime = t;
    }
  }

  if (!latest) return NO_STAGE;

  // 予選と本戦の両方が立っている対戦は不正なので、引き継がない(フォームが送信できなくなる)
  if (latest.qualifying_round_flg && latest.final_tournament_flg) return NO_STAGE;

  return {
    qualifyingRoundFlg: latest.qualifying_round_flg,
    finalTournamentFlg: latest.final_tournament_flg,
  };
}

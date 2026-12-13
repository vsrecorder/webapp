// 施策E-1: 対戦結果の追加直後に出すシート(環境リターン)の数字を用意する。
// 「現在の対戦環境で、使用デッキがその相手のデッキに何勝何敗か」を、自分の対戦相手のデッキ集計
// (/api/users/[id]/opponent-deck-usage を使用デッキ・環境で絞ったもの)から引き当てる。
// 対戦結果の追加(CreateMatchModal)とクイック記録(QuickRecordCreate)で共有する。

import { EnvironmentType } from "@app/types/environment";
import { OpponentDeckUsageStatType } from "@app/types/opponent_deck_usage_stat";
import { MatchPokemonSpriteType } from "@app/types/pokemon_sprite";
import { isZeroDate, todayJSTDateString, toJSTDateString } from "@app/utils/date";
import { deckFingerprintKey } from "@app/utils/fingerprint";

type Sprite = Pick<MatchPokemonSpriteType, "id" | "position">;

export type OpponentMatchupCounts = {
  count: number; // 対戦数(引き分けを含む)
  wins: number;
  losses: number;
  draws: number;
  // 勝ち / (勝ち + 負け)。引き分けは分母から外す(上流の集計と同じ)。決着した対戦が無ければ null
  winRate: number | null;
  // いちばん新しい対戦から遡って続いている勝ちの数(負け・引き分けで途切れる)。
  // 上流が対戦ごとの勝敗(match_results)を返さなかったときは数えられないので null
  winStreak: number | null;
};

export type OpponentMatchup = OpponentMatchupCounts & {
  environmentTitle: string; // 集計した対戦環境の名前
};

/*
 * 相手のデッキの集計から、スプライト構成が同じ行を合算して返す。
 *
 * 上流は「デッキ名＋スプライトの並び」で行を分けるため、同じデッキでも名前の表記ゆれや
 * 1体目・2体目の入れ替えで行が割れる。環境データ(週次デッキ使用率)と同じ指紋
 * (表示2枠のスプライトを並び無視で正規化したもの)で突き合わせて、ひとまとめにする。
 * スプライト未設定なら名前しか手掛かりがなく誤って束ねやすいので null を返す。
 */
export function findOpponentMatchup(
  stat: Pick<OpponentDeckUsageStatType, "decks">,
  sprites: Sprite[],
): OpponentMatchupCounts | null {
  const fp = deckFingerprintKey(sprites, "exact");
  if (fp === "") return null;

  const rows = (stat.decks ?? []).filter(
    (d) => deckFingerprintKey(d.pokemon_sprites, "exact") === fp,
  );
  if (rows.length === 0) return null;

  const count = rows.reduce((sum, d) => sum + d.count, 0);
  const wins = rows.reduce((sum, d) => sum + d.wins, 0);
  // 上流の losses は引き分けを含まない。残りが引き分け
  const losses = rows.reduce((sum, d) => sum + d.losses, 0);
  const draws = Math.max(0, count - wins - losses);
  const decided = wins + losses;

  return {
    count,
    wins,
    losses,
    draws,
    winRate: decided > 0 ? wins / decided : null,
    winStreak: countWinStreak(rows),
  };
}

/*
 * まとめた行の対戦を通し番号(古い順)で並べ直し、末尾から続く勝ちを数える。
 * 通し番号は上流が応答全体で振っているので、行をまたいで並べ直せる。
 * どれかの行に勝敗の並びが無ければ(古い上流)、数えられないので null。
 */
function countWinStreak(rows: OpponentDeckUsageStatType["decks"]): number | null {
  if (rows.some((d) => !Array.isArray(d.match_results))) return null;

  const results = rows.flatMap((d) => d.match_results ?? []).sort((a, b) => a.seq - b.seq);
  let streak = 0;
  for (let i = results.length - 1; i >= 0 && results[i].result === "win"; i--) {
    streak++;
  }
  return streak;
}

/*
 * 記録の開催日(JSTの暦日)。未設定(ゼロ値)なら記録の作成日で見る。
 * このフォールバック順は戦績カード(RecordHero)の日付表示と揃えること。
 */
export function recordJSTDate(eventDate?: string, createdAt?: string | Date): string | null {
  const dateStr = !isZeroDate(eventDate) && eventDate ? eventDate : createdAt?.toString();
  if (!dateStr) return null;
  return toJSTDateString(dateStr);
}

// 指定日(JST "YYYY-MM-DD")の対戦環境。無い・取得失敗なら null
async function fetchEnvironmentOn(date: string): Promise<EnvironmentType | null> {
  try {
    const res = await fetch(`/api/environments?date=${date}`, { cache: "no-store" });
    if (!res.ok) return null;
    const env: EnvironmentType | null = await res.json();
    return env?.id ? env : null;
  } catch {
    return null;
  }
}

/*
 * 現在の対戦環境で、使用デッキがその相手のデッキに何勝何敗かを引く。
 *
 * 次のときは null(シートは出さず、いつもの完了通知にする)。
 * - 使用デッキが未設定(何に対する勝率か決まらない)
 * - 相手のデッキのスプライトが未設定(突き合わせられない)
 * - 記録の開催日が現在の対戦環境に入っていない(遡って記録した対戦。いまの環境の数字には
 *   含まれないので、出すと「今の1戦を足した結果」と食い違う)
 * - 取得に失敗した、または集計に今の1戦が見当たらない
 *
 * 環境の所属は上流が日付と公式イベントの例外で決めるため、手元で日付の範囲を比べず、
 * 「記録の開催日の環境」と「今日の環境」を同じAPIで引いて ID で比べる。
 * 保存の後に呼ぶので、返る数字には今の1戦が含まれている。
 */
export async function fetchOpponentMatchup({
  userId,
  deckId,
  regulationId,
  eventDate,
  createdAt,
  sprites,
}: {
  userId: string;
  deckId: string;
  regulationId?: number;
  eventDate?: string;
  createdAt?: string | Date;
  sprites: Sprite[];
}): Promise<OpponentMatchup | null> {
  if (!userId || !deckId) return null;
  if (deckFingerprintKey(sprites, "exact") === "") return null;

  const recordDate = recordJSTDate(eventDate, createdAt);
  if (!recordDate) return null;

  const today = todayJSTDateString();
  const [current, recordEnv] = await Promise.all([
    fetchEnvironmentOn(today),
    recordDate === today ? null : fetchEnvironmentOn(recordDate),
  ]);
  if (!current) return null;
  if (recordDate !== today && recordEnv?.id !== current.id) return null;

  const params = new URLSearchParams();
  params.set("deck_id", deckId);
  params.set("environment_id", current.id);
  if (regulationId) params.set("regulation_id", String(regulationId));
  // 連勝を数えるため、対戦ごとの勝敗も取る
  params.set("with_match_results", "true");

  const res = await fetch(
    `/api/users/${encodeURIComponent(userId)}/opponent-deck-usage?${params.toString()}`,
    { cache: "no-store" },
  );
  if (!res.ok) return null;
  const stat: OpponentDeckUsageStatType = await res.json();

  const counts = findOpponentMatchup(stat, sprites);
  if (!counts || counts.count === 0) return null;

  return { ...counts, environmentTitle: current.title };
}

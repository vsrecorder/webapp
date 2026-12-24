import { MatchType } from "@app/types/match";
import { LabArchetypeType } from "@app/types/next_step";
import { MatchPokemonSpriteType } from "@app/types/pokemon_sprite";
import { deckFingerprintKey } from "@app/utils/fingerprint";
import { NEXT_LINE_PREFIX } from "@app/utils/matchMemoTemplate";
import { sortedSprites } from "@app/utils/spriteSlot";

/*
 * 勝ち越せなかった記録に出す「次に向けて」のカード(SECOND_WEEK_PLAN.md §6.5 案8)の判定。
 *
 * 1週目に2〜5戦して勝ち越せなかった人は、10人とも翌週に記録していなかった(勝ち越した人は
 * 9/22)。負けたまま「次」が見えずに離れている、という見立てで、記録の詳細画面に
 *   ① 負けた相手のデッキ(環境でどれくらい使われているか・入賞デッキへの入口)
 *   ② 自分のデッキと入賞デッキの比較
 *   ③ 次に試すことを書く入口
 * を1枚にまとめて出す。
 *
 * 「最初はみんな負けます」とは書かない。始めたばかりの人の 61% は1週目に勝率 60% 以上で、
 * 事実と違う。画面にも「負け越し」という言葉は出さない。
 *
 * ここはサーバ・クライアントの両方から読むので、ブラウザ専用の処理は置かない。
 */

// カードを出す記録の、決着した対戦の下限。1戦だけの記録は振り返る材料が少ない
export const NEXT_STEP_MIN_DECIDED = 2;

// ①に並べる相手のデッキの上限
export const NEXT_STEP_OPPONENT_LIMIT = 3;

// 「環境で◯番目に多いデッキ」と添える順位の上限。これより下は珍しいデッキなので添えない
export const NEXT_STEP_ENV_RANK_LIMIT = 10;

/*
 * × で閉じた記録を覚えておく localStorage のキー。値は記録IDの配列(JSON)。
 *
 * 案A(次はどこで対戦する？)は「次の記録まで出さない」なので直近の1件だけを cookie に持つが、
 * こちらは「その記録では二度と出さない」。閉じた記録を何件も覚えておくので localStorage にする。
 */
export const NEXT_STEP_DISMISSED_KEY = "vsrec:next-step-dismissed";
const NEXT_STEP_DISMISSED_LIMIT = 50;

/*
 * 閉じた記録のうち、新しい数件だけを写しておく cookie。正は localStorage で、こちらは
 * 記録詳細を URL から直接開いたとき、サーバが骨格にカードを置かないようにするためだけに使う
 * (utils/recordNextCardServer)。毎回送られるので件数を絞る。
 */
export const NEXT_STEP_DISMISSED_COOKIE = "nextStepDismissed";
export const NEXT_STEP_DISMISSED_COOKIE_MAX_AGE = 60 * 60 * 24 * 60;
const NEXT_STEP_DISMISSED_COOKIE_LIMIT = 5;

export function nextStepDismissedCookieValue(stored: string): string {
  return JSON.stringify(
    parseNextStepDismissed(stored).slice(-NEXT_STEP_DISMISSED_COOKIE_LIMIT),
  );
}

// 保存されている値から、閉じた記録IDの一覧を読む。形の違う値は「無い」として扱う
export function parseNextStepDismissed(raw: string | null | undefined): string[] {
  if (!raw) return [];

  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

// 閉じた記録を足した保存値を作る。古いものから捨てて上限に収める
export function addNextStepDismissed(raw: string | null | undefined, recordId: string): string {
  const ids = parseNextStepDismissed(raw).filter((id) => id !== recordId);
  ids.push(recordId);

  return JSON.stringify(ids.slice(-NEXT_STEP_DISMISSED_LIMIT));
}

type SummaryMatch = Pick<
  MatchType,
  | "id"
  | "victory_flg"
  | "draw_flg"
  | "default_victory_flg"
  | "default_defeat_flg"
  | "opponents_deck_info"
  | "memo"
  | "pokemon_sprites"
>;

export type NextStepOpponent = {
  // 同じ相手をまとめる鍵。スプライトがあれば指紋、無ければ名前
  key: string;
  // 相手のデッキ名(いちばん新しい負けで入れた名前)
  name: string;
  // 相手のデッキのスプライト(いちばん新しい負けで付けたもの)。付けていなければ空
  sprites: MatchPokemonSpriteType[];
  // この記録でその相手に負けた数
  losses: number;
};

export type NextStepSummary = {
  // カードを出す記録か(決着が2戦以上・勝ちが負け以下・相手のいる負けが1つ以上)
  eligible: boolean;
  wins: number;
  losses: number;
  // 負けた相手のデッキ。負けた数の多い順、同じなら新しい順。最大3つ
  opponents: NextStepOpponent[];
  // 「次に試すこと」を書きに行く対戦(相手のいる負けのうち、いちばん後ろのもの)。無ければ null
  lastLostMatchId: string | null;
  // この記録のメモにもう書いてある「次に試すこと：」の中身(後ろの対戦を優先)。無ければ null
  nextTry: string | null;
};

// core-apiserver の entity.ExtractMatchNextTry と同じ規則(全角・半角のコロン、行頭の空白を許す)
const NEXT_TRY_LABEL = NEXT_LINE_PREFIX.replace(/[：:]$/, "");
const NEXT_TRY_LINE = new RegExp(`^\\s*${NEXT_TRY_LABEL}[：:]\\s*(.*?)\\s*$`);

// メモの「次に試すこと：」の行の中身。行が無い・中身が空なら ""。複数あれば中身のある最初の行
export function extractNextTry(memo: string | null | undefined): string {
  for (const line of (memo ?? "").split("\n")) {
    const matched = NEXT_TRY_LINE.exec(line.replace(/\r$/, ""));
    if (!matched) continue;

    const text = matched[1].trim();
    if (text !== "") return text;
  }

  return "";
}

/*
 * 対戦一覧(画面の並び = 1戦目から)から、カードの材料をまとめる。
 *
 * 勝ち負けの数は戦績の表示(summarizeMatches)と同じく不戦勝・不戦敗も数える。画面の
 * 「1勝2敗」と食い違わせないため。ただし①に挙げる相手と③の書き先は、相手のいる負け
 * (不戦敗でない負け)だけにする。不戦敗には振り返る相手がいない。
 */
export function summarizeNextStep(matches: readonly SummaryMatch[]): NextStepSummary {
  let wins = 0;
  let losses = 0;

  const byKey = new Map<string, NextStepOpponent & { lastIndex: number }>();
  let lastLostMatchId: string | null = null;
  let nextTry: string | null = null;

  matches.forEach((match, index) => {
    const text = extractNextTry(match.memo);
    if (text !== "") nextTry = text;

    if (match.draw_flg) return;

    if (match.victory_flg) {
      wins++;
      return;
    }

    losses++;
    if (match.default_defeat_flg || match.default_victory_flg) return;

    lastLostMatchId = match.id;

    const name = (match.opponents_deck_info ?? "").trim();
    const sprites = sortedSprites(match.pokemon_sprites ?? []);
    const fingerprint = deckFingerprintKey(sprites, "exact");
    // スプライトも名前も無い相手は、並べても何も伝わらないので挙げない
    if (fingerprint === "" && name === "") return;

    const key = fingerprint !== "" ? `s:${fingerprint}` : `n:${name}`;
    const found = byKey.get(key);

    if (found) {
      found.losses++;
      found.lastIndex = index;
      if (name !== "") found.name = name;
      found.sprites = sprites;
    } else {
      byKey.set(key, { key, name, sprites, losses: 1, lastIndex: index });
    }
  });

  const opponents = [...byKey.values()]
    .sort((a, b) => b.losses - a.losses || b.lastIndex - a.lastIndex)
    .slice(0, NEXT_STEP_OPPONENT_LIMIT)
    .map(({ key, name, sprites, losses: count }) => ({ key, name, sprites, losses: count }));

  return {
    eligible:
      wins + losses >= NEXT_STEP_MIN_DECIDED && wins <= losses && lastLostMatchId !== null,
    wins,
    losses,
    opponents,
    lastLostMatchId,
    nextTry,
  };
}

// 「環境でいちばん多い」「環境で2番目に多い」。上位でなければ null(添えない)。
// デッキ名のすぐ下に置くので「デッキ」は付けない(幅 390px で使用率と1行に収めるため)
export function envRankLabel(rank: number | null | undefined): string | null {
  if (rank == null || rank < 1 || rank > NEXT_STEP_ENV_RANK_LIMIT) return null;

  return rank === 1 ? "環境でいちばん多い" : `環境で${rank}番目に多い`;
}

// 使用率(0〜1)を「12.3%」の形にする
export function usageRateLabel(rate: number): string {
  return `${(Math.round(rate * 1000) / 10).toFixed(1)}%`;
}

// 名前の表記の違い(全角・半角、空白、英字の大文字・小文字)をならす
function normalizeDeckName(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
}

function sameSpriteSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length === 0 || a.length !== b.length) return false;

  const set = new Set(a);
  return b.every((id) => set.has(id));
}

export type LabArchetypeMatch = {
  archetype: LabArchetypeType;
  // 型まで決まったときだけ入る(スプライトの組み合わせが型と一致したとき)
  variantId: string | null;
};

// その種類の型のうち、スプライトの組み合わせが一致し、種類そのものとは違うもの(型に固有の
// 2体目がある型)。無ければ null(型までは決めない)
function distinctVariantId(archetype: LabArchetypeType, ids: readonly string[]): string | null {
  const variant = archetype.variants.find((v) => sameSpriteSet(v.sprites, ids));
  if (!variant || sameSpriteSet(variant.sprites, archetype.sprites)) return null;

  return variant.id;
}

/*
 * 負けた相手のデッキを、バトラボのデッキ種類に当てる。当てられなければ null(リンクを出さない)。
 *
 * 相手のデッキ名は利用者が自由に書いた文字列なので、次の順で確かめる。
 *   1. 名前が種類の名前と同じ(表記の違いはならす)
 *   2. スプライトの組み合わせが、種類かその型と同じ
 *   3. 1体目のスプライトが同じ種類が、1つだけある
 * どれにも当たらない・候補が絞れないときは決めない。違う種類のページへ送るより、
 * リンクを出さないほうがよい。
 *
 * 2 は、1体目が同じ種類から先に見る。バトラボには同じ組み合わせを持つ種類が2つあることが
 * ある(「メガゲッコウガex」の型「ゲッコウガex」と、「ゲッコウガex」の型「メガゲッコウガex」)。
 * 利用者が1体目に置いたほうを主役として、そちらの種類へ送る。
 */
export function findLabArchetype(
  archetypes: readonly LabArchetypeType[],
  opponent: Pick<NextStepOpponent, "name" | "sprites">,
): LabArchetypeMatch | null {
  const ids = sortedSprites(opponent.sprites)
    .slice(0, 2)
    .map((sprite) => sprite.id);

  const name = normalizeDeckName(opponent.name);
  if (name !== "") {
    const byName = archetypes.find((a) => normalizeDeckName(a.name) === name);
    // 種類は名前で決め、型はスプライトで決める
    if (byName) return { archetype: byName, variantId: distinctVariantId(byName, ids) };
  }

  if (ids.length === 0) return null;

  const byFirst = archetypes.filter((a) => a.sprites[0] === ids[0]);
  const others = archetypes.filter((a) => a.sprites[0] !== ids[0]);

  for (const archetype of [...byFirst, ...others]) {
    const matched =
      archetype.variants.some((v) => sameSpriteSet(v.sprites, ids)) ||
      sameSpriteSet(archetype.sprites, ids);
    if (matched) return { archetype, variantId: distinctVariantId(archetype, ids) };
  }

  return byFirst.length === 1 ? { archetype: byFirst[0], variantId: null } : null;
}

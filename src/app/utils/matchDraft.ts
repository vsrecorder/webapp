/*
 * 対戦の追加モーダル(CreateMatchModal)の、書きかけの入力(下書き)。
 *
 * シートを下へ引いて閉じた、ページが読み込み直された、アプリが裏で終了した、といったときに、
 * 打った内容(相手のデッキ・サイド・メモなど)が消えないよう、記録ごとに端末(localStorage)へ残す。
 * 次に同じ記録で開いたときに続きから入力でき、保存できたら消す。
 *
 * 端末の中だけのもので、サーバへは送らない。ログアウト・退会のときにまとめて消す(clearMatchDrafts)。
 */
import { PokemonSpriteType } from "@app/types/pokemon_sprite";
import { GameInput, newGameInputs } from "@app/utils/bo3";
import { readLocalStorage, writeLocalStorage } from "@app/utils/localStorageStore";

export const MATCH_DRAFTS_KEY = "vsrec:match-drafts";

// 残しておく期間。大会の翌日に思い出して続きを書く、くらいまでは残す
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

// 残しておく記録の数。超えたら古いものから消す
const MAX_DRAFTS = 5;

// 対戦の追加モーダルの入力値。勝敗と先攻/後攻は、未選択が "-1"
export type MatchFormValues = {
  selectedTab: string;
  qualifyingRoundFlg: boolean;
  finalTournamentFlg: boolean;
  opponentsDeckInfo: string;
  pokemonSprite1: PokemonSpriteType | null;
  pokemonSprite2: PokemonSpriteType | null;
  isGoFirst: string;
  isVictory: string;
  isGroupMatchVictory: string;
  bo3Games: GameInput[];
  isDefaultVictory: boolean;
  isDefaultDefeat: boolean;
  yourPrizeCards: number;
  opponentsPrizeCards: number;
  memo: string;
  tagIds: string[];
  ignoreStatsFlg: boolean;
};

export const emptyMatchForm = (): MatchFormValues => ({
  selectedTab: "bo1",
  qualifyingRoundFlg: false,
  finalTournamentFlg: false,
  opponentsDeckInfo: "",
  pokemonSprite1: null,
  pokemonSprite2: null,
  isGoFirst: "-1",
  isVictory: "-1",
  isGroupMatchVictory: "-1",
  bo3Games: newGameInputs(),
  isDefaultVictory: false,
  isDefaultDefeat: false,
  yourPrizeCards: 0,
  opponentsPrizeCards: 0,
  memo: "",
  tagIds: [],
  ignoreStatsFlg: false,
});

/*
 * 何か入力されているか。タブと「予選/本戦」だけなら、入力とは見なさない
 * (予選/本戦は開いたときに最後の対戦から自動で選ばれる。何も打っていないのに下書きが残ると、
 * 次に開いたとき、最後の対戦から選び直されなくなる)
 */
export function hasMatchInput(values: MatchFormValues): boolean {
  const empty = emptyMatchForm();

  return (Object.keys(empty) as (keyof MatchFormValues)[]).some(
    (key) =>
      key !== "selectedTab" &&
      key !== "qualifyingRoundFlg" &&
      key !== "finalTournamentFlg" &&
      JSON.stringify(values[key]) !== JSON.stringify(empty[key]),
  );
}

type StoredDraft = { savedAt: number; values: MatchFormValues };

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isSpriteOrNull = (v: unknown) => v === null || (isObject(v) && typeof v.id === "string");

const isGame = (v: unknown) =>
  isObject(v) &&
  typeof v.goFirst === "string" &&
  typeof v.victory === "string" &&
  typeof v.yourPrizeCards === "number" &&
  typeof v.opponentsPrizeCards === "number";

// 形の違うもの(項目を足す前の版が書いたもの・壊れたもの)は、下書きが無いものとして扱う
function isMatchFormValues(v: unknown): v is MatchFormValues {
  if (!isObject(v)) return false;

  const empty = emptyMatchForm();
  return (Object.keys(empty) as (keyof MatchFormValues)[]).every((key) => {
    const value = v[key];
    switch (key) {
      case "pokemonSprite1":
      case "pokemonSprite2":
        return isSpriteOrNull(value);
      case "bo3Games":
        return (
          Array.isArray(value) && value.length === empty.bo3Games.length && value.every(isGame)
        );
      case "tagIds":
        return Array.isArray(value) && value.every((id) => typeof id === "string");
      default:
        return typeof value === typeof empty[key];
    }
  });
}

// 期限内で形の正しい下書きだけを返す(記録の ID → 下書き)
function readDrafts(now: number): Record<string, StoredDraft> {
  const raw = readLocalStorage(MATCH_DRAFTS_KEY);
  if (!raw) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isObject(parsed)) return {};

  return Object.fromEntries(
    Object.entries(parsed).filter(
      (entry): entry is [string, StoredDraft] =>
        isObject(entry[1]) &&
        typeof entry[1].savedAt === "number" &&
        now - entry[1].savedAt < MAX_AGE_MS &&
        isMatchFormValues(entry[1].values),
    ),
  );
}

function storeDrafts(drafts: Record<string, StoredDraft>): void {
  const entries = Object.entries(drafts)
    .sort(([, a], [, b]) => b.savedAt - a.savedAt)
    .slice(0, MAX_DRAFTS);

  writeLocalStorage(
    MATCH_DRAFTS_KEY,
    entries.length > 0 ? JSON.stringify(Object.fromEntries(entries)) : null,
  );
}

export function readMatchDraft(recordId: string): MatchFormValues | null {
  return readDrafts(Date.now())[recordId]?.values ?? null;
}

// 入力値を下書きとして残す。何も入力されていなければ、残っている下書きを消す
export function saveMatchDraft(recordId: string, values: MatchFormValues): void {
  if (!hasMatchInput(values)) {
    removeMatchDraft(recordId);
    return;
  }

  const now = Date.now();
  storeDrafts({ ...readDrafts(now), [recordId]: { savedAt: now, values } });
}

export function removeMatchDraft(recordId: string): void {
  const drafts = readDrafts(Date.now());
  if (!(recordId in drafts)) return;

  delete drafts[recordId];
  storeDrafts(drafts);
}

export function clearMatchDrafts(): void {
  writeLocalStorage(MATCH_DRAFTS_KEY, null);
}

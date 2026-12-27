import {
  UI_DEFAULT_DECK_USAGE_GROUPING,
  normalizeDeckUsageGrouping,
} from "@app/utils/deckUsageGrouping";
import { getPokemonSpriteNames, PokemonSpriteNames } from "@app/utils/pokemonSpriteNamesServer";
import { spriteNameKey } from "@app/utils/searchText";
import { fetchUpstream, upstreamUrl } from "@app/utils/upstream";
import { addDays, currentWeekValue, generateWeekOptions, lastWeekValue } from "@app/utils/week";
import {
  buildWeeklyDeckUsageTrend,
  buildWeeklyDeckUsageTrendMembers,
  DeckUsageTrendRange,
  trendWeeks,
} from "@app/utils/weeklyDeckUsageTrend";

import {
  InitialWeeklyDeckUsageType,
  WeeklyDeckUsageGroupingType,
  WeeklyDeckUsageItemType,
  WeeklyDeckUsageStatType,
} from "@app/types/weekly_deck_usage_stat";
import {
  WeeklyDeckUsageTrendMembersType,
  WeeklyDeckUsageTrendType,
} from "@app/types/weekly_deck_usage_trend";

/*
 * サーバ側(BFF・OGP画像)から週次デッキ使用率を取る。使用率順位の推移 API と、
 * 対戦環境分析ページの OGP 画像で共有する。
 *
 * 上流の週次集計は Data Cache に載せる。推移1回で上流を最大12回呼び、上流は1回ごとに
 * 前週ぶんも集計するため、キャッシュ無しでは1リクエストで最大24週ぶんの集計が走る
 * (実測: 12週の推移を同時に10件受けると応答が 0.3秒 → 2.4秒)。集計は利用者ごとに
 * 変わらない共通のデータなので、期間内は上流を週ごとに1回呼ぶだけで済ませる。
 * OGP 画像も同じ URL で取るので、推移を見た直後なら上流を呼ばずに描ける。
 *
 * 期間は週の新しさで分ける。今週・先週は記録が後から足されやすい(週末の大会を翌週に
 * 記録する)ため短く、それより前の週はほとんど動かないため長くする。
 * ランキングのタブは毎回上流を呼ぶので、直近の週は最大で RECENT ぶん数字がずれうる。
 *
 * cache: "force-cache" を明示するのは、no-store と revalidate を併用すると
 * 両方無視されるため(Next.js の fetch の仕様。api/regulations と同じ)。
 */
const RECENT_REVALIDATE_SECONDS = 300;
const PAST_REVALIDATE_SECONDS = 3600;

// 数字がまだ動く週(今週・先週)か。それより前の週は集計が確定しているとみなす
export function isRecentWeek(week: string, currentWeek = currentWeekValue()): boolean {
  return week >= addDays(currentWeek, -7);
}

export async function fetchWeeklyDeckUsage(
  week: string,
  grouping: WeeklyDeckUsageGroupingType,
): Promise<WeeklyDeckUsageStatType> {
  const query = new URLSearchParams({ week, grouping });

  return await fetchUpstream<WeeklyDeckUsageStatType>(
    upstreamUrl`/api/v1beta/deck_meta/weekly_usage?${query}`,
    {
      cache: "force-cache",
      next: {
        revalidate: isRecentWeek(week) ? RECENT_REVALIDATE_SECONDS : PAST_REVALIDATE_SECONDS,
      },
      method: "GET",
      headers: {
        Accept: "application/json",
      },
    },
  );
}

/*
 * 集計のスプライトに、ポケモン名(name)を書き込んで返す(画像の alt 用)。
 *
 * ランキングの行はスプライトだけでデッキを表していて、デッキ名の文字が無い。alt が ID のままだと、
 * HTML を読む側(検索エンジン・読み上げ)には何のデッキの行か伝わらない。
 * 内訳(members)も同じ形なので、入れ子の先まで書き込む。名前の分からないスプライトはそのまま。
 */
export function nameWeeklyDeckUsageSprites(
  stat: WeeklyDeckUsageStatType,
  names: PokemonSpriteNames,
): WeeklyDeckUsageStatType {
  const nameItem = (item: WeeklyDeckUsageItemType): WeeklyDeckUsageItemType => ({
    ...item,
    pokemon_sprites: (item.pokemon_sprites ?? []).map((sprite) => {
      const name = names[spriteNameKey(sprite.id)];
      return name ? { ...sprite, name } : sprite;
    }),
    ...(item.members ? { members: item.members.map(nameItem) } : {}),
  });

  return { ...stat, decks: (stat.decks ?? []).map(nameItem) };
}

/*
 * ランキングで最初に出す週と集計単位を、URL のクエリから決める。
 *
 * パネル(WeeklyDeckUsagePanel)の初期値と同じ規則。週は選べる週(今週を含む直近12週)だけを
 * 受け付け、それ以外は先週にする。集計単位は未指定・未知の値なら「1体目でまとめる」。
 * OGP(generateMetadata)もこれで決める(画像のキーになるので、任意の値を通さない)。
 */
export function initialWeeklyDeckUsageQuery(
  weekParam: string | null,
  groupingParam: string | null,
): { week: string; grouping: WeeklyDeckUsageGroupingType } {
  return {
    week:
      weekParam && generateWeekOptions(12).some((option) => option.value === weekParam)
        ? weekParam
        : lastWeekValue(),
    grouping: normalizeDeckUsageGrouping(groupingParam, UI_DEFAULT_DECK_USAGE_GROUPING),
  };
}

/*
 * ページの最初の描画に載せるランキングを待つ上限。
 *
 * 集計は Data Cache にあれば数 ms、無ければ上流で 0.1〜0.2 秒。core-apiserver に届かないときは
 * fetchCoreApi が 5 秒つなぎ直すので、そのまま待つとページごと 5 秒出なくなる。
 * 上限を過ぎたら載せるのを諦め、これまでどおりブラウザが取りに行く(骨格 → ランキング)。
 */
export const INITIAL_WEEKLY_DECK_USAGE_WAIT_MS = 1500;

/*
 * ページの最初の描画に載せるランキング(対戦環境分析)。
 *
 * ランキングはブラウザが開いてから取りに行く作りで、サーバが返す HTML には見出しと注記しか
 * 無かった(本文 766 文字)。最初に出す週のぶんだけサーバで取って HTML に載せる。
 * 取得は推移・OGP 画像と同じ Data Cache(今週・先週は 5 分、それより前は 1 時間)を使うので、
 * 見る人やクローラが増えても上流の集計は増えない。
 *
 * 取れない・間に合わないときは null(ページは出す。ブラウザが取りに行く)。
 */
export async function getInitialWeeklyDeckUsage(
  week: string,
  grouping: WeeklyDeckUsageGroupingType,
): Promise<InitialWeeklyDeckUsageType | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), INITIAL_WEEKLY_DECK_USAGE_WAIT_MS);
  });

  const load = (async () => {
    try {
      const [stat, names] = await Promise.all([
        fetchWeeklyDeckUsage(week, grouping),
        getPokemonSpriteNames(),
      ]);

      // 形の違う応答は載せない(パネルが decks を配列として読む)
      if (!stat || !Array.isArray(stat.decks)) return null;

      return { week, grouping, stat: nameWeeklyDeckUsageSprites(stat, names) };
    } catch (error) {
      console.warn("failed to load the initial weekly deck usage", error);

      return null;
    }
  })();

  try {
    return await Promise.race([load, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// 期間の推移(1体目でまとめた集計)を組み立てる。範囲の検証は呼び出し側で済ませること
export async function fetchWeeklyDeckUsageTrend(
  range: DeckUsageTrendRange,
): Promise<WeeklyDeckUsageTrendType> {
  // 古い週が先頭
  const stats = await Promise.all(
    trendWeeks(range).map((week) => fetchWeeklyDeckUsage(week, "first_sprite")),
  );
  return buildWeeklyDeckUsageTrend(stats);
}

// 推移グラフで選んだ1系列の、週ごとの組み合わせの内訳。推移と同じ URL で取るので、
// 推移を表示した直後なら上流を呼ばずに Data Cache から組み立てられる
export async function fetchWeeklyDeckUsageTrendMembers(
  range: DeckUsageTrendRange,
  fingerprint: string,
): Promise<WeeklyDeckUsageTrendMembersType> {
  const stats = await Promise.all(
    trendWeeks(range).map((week) => fetchWeeklyDeckUsage(week, "first_sprite")),
  );
  return buildWeeklyDeckUsageTrendMembers(stats, fingerprint);
}

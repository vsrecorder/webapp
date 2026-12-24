// ふりかえりカードをシェアするときのポスト文。
// カード1枚ごとに、その1枚が言っていることだけを書く。
// 末尾のハッシュタグまで含めた完成形を返す（呼び出し側で足さない）。
//
// ハッシュタグは分析パネルのシェア（utils/panelPostText.ts）と揃えること。

import { UserStatType } from "@app/types/user_stat";
import { DeckUsageItemType } from "@app/types/deck_usage_stat";
import { OpponentDeckUsageItemType } from "@app/types/opponent_deck_usage_stat";
import { UserStreakType } from "@app/types/streak";
import { drawCount } from "@app/components/molecules/UserStat/UserStatSummary";
import {
  periodNextLabel,
  periodParticle,
  periodTitle,
  type RecapPeriod,
} from "@app/utils/recapPeriod";
import { totalEventStamps, type EventStampRow } from "@app/utils/eventStamps";
import { YearMemorableEventType, YearTrophiesType } from "@app/types/year_report";
import { type YearMonthlySummary } from "@app/utils/yearMonthly";
import { type YearMatchups } from "@app/utils/yearMatchup";
import { monthDayLabel, winStreakRangeLabel, type YearWinStreak } from "@app/utils/yearWinStreak";
import { type RecapStreakVariant } from "@app/utils/recapStreak";

const HASHTAG = "#バトレコ";

// months・decklist1〜3・matchup・winstreak・memories・trophies は年のレポートだけに出る
export type RecapDeckListKind = "decklist1" | "decklist2" | "decklist3";
export type RecapCardKind =
  | "summary"
  | "months"
  | "deck"
  | RecapDeckListKind
  | "opponent"
  | "matchup"
  | "winstreak"
  | "memories"
  | "trophies"
  | "events"
  | "streak"
  | "outro";

// デッキのレシピのページ。多く使った順に3枚まで
export const RECAP_DECK_LIST_KINDS: RecapDeckListKind[] = ["decklist1", "decklist2", "decklist3"];

// レシピのページに出すデッキ(年のレポートだけ)
export type RecapDeckListItem = {
  kind: RecapDeckListKind;
  // 何番目に多く使ったデッキか(1 始まり)
  rank: number;
  deck: DeckUsageItemType;
  code: string;
};

export type RecapPostContext = {
  period: RecapPeriod;
  stat: UserStatType;
  deck?: DeckUsageItemType;
  opponent?: OpponentDeckUsageItemType;
  // 相手のデッキ集計側の総試合数。usage_rate の分母はこちらなので、
  // 「N戦中M回」を書くときは stat.total_matches ではなくこれを使う
  opponentTotalMatches?: number;
  // 相手のデッキの、同じ期間の環境全体での使用率(0〜1)。引けなければ null
  envRate?: number | null;
  streak?: UserStreakType;
  // 連続記録のカードが出している数字("longest" は年のレポートだけ。未指定は "current")
  streakVariant?: RecapStreakVariant;
  // 大会スタンプの行(カードに出したもの)。カードが無い期間は undefined
  eventStamps?: EventStampRow[];
  // ここから下は年のレポートだけ
  // 月ごとの対戦数
  monthly?: YearMonthlySummary;
  // 思い出の大会(カードに出したもの)
  memorableEvents?: YearMemorableEventType[];
  // デッキのレシピ(カードに出したもの)
  deckLists?: RecapDeckListItem[];
  // いちばん勝てた相手・いちばん苦戦した相手
  matchups?: YearMatchups;
  // 最長の連勝と、いちばん対戦した日
  winStreak?: YearWinStreak;
  // 入賞のまとめ
  trophies?: YearTrophiesType;
};

function recordText(wins: number, losses: number, draws: number): string {
  return `${wins}勝${losses}敗${draws > 0 ? `${draws}分` : ""}`;
}

/*
 * まとめてシェアで選ぶページの数。週・月・環境のレポートで画像にするページと、
 * どのレポートでもポスト文で触れるページは、この数に絞る。
 */
export const SHARE_ALL_MAX_IMAGES = 4;

/*
 * X の1ポストに付けられる画像の上限。2026-11-12 に4枚から20枚へ増えた。
 * 年のレポートは、締めのほかの全部のページ(最大13枚)を載せる。
 */
export const X_MAX_IMAGES = 20;

// まとめてシェアで画像にするページの数の上限
export function shareAllLimit(period: RecapPeriod): number {
  return period.kind === "year" ? X_MAX_IMAGES : SHARE_ALL_MAX_IMAGES;
}

/*
 * ページを絞るときに残す順(上ほど残す)。
 * 締めは他のページの要約なので最初に外し、連続記録は期間の集計ではない(いま何週続いているか)
 * ので次に外す。外したページも1枚ずつのシェアからは出せる。
 *
 * 年のレポートはページが多い。まとめ・相棒デッキに続けて、年にしか無い入賞のまとめ・思い出の大会・
 * いちばん使ったデッキのレシピを残す(入賞のある人は、入賞と思い出の大会が入る。入賞の無い人は
 * 思い出の大会とレシピ)。2番目・3番目のレシピは相棒デッキのページと重なるので後ろ。
 * 年にしか無いページの位置は、週・月・環境の選び方を変えない。
 */
const SHARE_ALL_PRIORITY: RecapCardKind[] = [
  "summary",
  "deck",
  "trophies",
  "memories",
  "decklist1",
  "winstreak",
  "matchup",
  "months",
  "opponent",
  "events",
  "decklist2",
  "decklist3",
  "streak",
  "outro",
];

// 画面に出ている順のページから、まとめてシェアに載せるものを選ぶ。並びは画面の順のまま
export function pickShareAllKinds(
  kinds: RecapCardKind[],
  max: number = SHARE_ALL_MAX_IMAGES,
): RecapCardKind[] {
  const keep = new Set(
    [...kinds]
      .sort((a, b) => SHARE_ALL_PRIORITY.indexOf(a) - SHARE_ALL_PRIORITY.indexOf(b))
      .slice(0, max),
  );
  return kinds.filter((kind) => keep.has(kind));
}

/*
 * まとめてシェアで画像にするページ。週・月・環境のレポートは4枚に絞る。
 * 年のレポートは枚数では絞らないが、締めは他のページの要約なので、枚数によらず外す。
 */
export function pickShareAllImageKinds(
  kinds: RecapCardKind[],
  period: RecapPeriod,
): RecapCardKind[] {
  const candidates =
    period.kind === "year" ? kinds.filter((kind) => kind !== "outro") : kinds;
  return pickShareAllKinds(candidates, shareAllLimit(period));
}

// まとめてシェアの説明で、外したページを呼ぶ名前
export const RECAP_CARD_LABEL: Record<RecapCardKind, string> = {
  summary: "まとめ",
  months: "月ごとの対戦数",
  deck: "相棒デッキ",
  decklist1: "いちばん使ったデッキのレシピ",
  decklist2: "2番目に使ったデッキのレシピ",
  decklist3: "3番目に使ったデッキのレシピ",
  opponent: "相手のデッキ",
  matchup: "相性",
  winstreak: "最長の連勝",
  memories: "思い出の大会",
  trophies: "入賞のまとめ",
  events: "大会スタンプ",
  streak: "連続記録",
  outro: "締め",
};

// まとめてシェアのモーダルの説明。絞ったときは、何を外したかと、それをどう出せるかまで書く
export function buildShareAllDescription(
  allKinds: RecapCardKind[],
  pickedKinds: RecapCardKind[],
): string {
  const n = pickedKinds.length;
  const omitted = allKinds.filter((kind) => !pickedKinds.includes(kind));
  // 5枚以上は、上限が増えたあとの版のアプリでないと付けられない
  const appNote = n > 4 ? "X に5枚以上を付けるには、最新版の X アプリが必要です。" : "";
  if (omitted.length === 0) {
    return `${n}枚すべてを画像にして、ポスト文と一緒にシェアできます。${appNote}`;
  }
  return (
    `${n}枚を画像にして、ポスト文と一緒にシェアできます。` +
    `${omitted.map((kind) => RECAP_CARD_LABEL[kind]).join("・")}のページは含めていません` +
    `（1枚ずつのシェアから出せます）。${appNote}`
  );
}

/*
 * まとめてシェアするときのポスト文。
 *
 * 画像を1枚ずつ説明すると長くなるので、レポート全体の要点だけを並べる。
 * 相棒・相手・大会スタンプ・連続記録は、そのページを画像に載せるときだけ触れる
 * （画像に無いページの文が載ると、画像と食い違う）。触れるページは kinds で渡す
 * (pickShareAllKinds で4つに絞ったもの)。年のレポートは画像には締めのほかの全部のページを載せるが、
 * 文まで全部に触れると X の文字数に収まらないので、同じ4つに絞って渡す。
 */
export function buildRecapAllPostText(
  ctx: RecapPostContext,
  kinds: RecapCardKind[],
): string {
  const { stat } = ctx;
  const has = (kind: RecapCardKind) => kinds.includes(kind);
  const record = recordText(stat.wins, stat.losses, drawCount(stat));
  const lines: string[] = [
    `${periodTitle(ctx.period)}のバトルレポート`,
    "",
    `${stat.total_matches}戦 ${record}（勝率 ${(stat.win_rate * 100).toFixed(1)}%）`,
  ];

  if (has("deck") && ctx.deck) {
    lines.push(`相棒デッキは『${ctx.deck.name.trim() || "名前のないデッキ"}』`);
  }
  if (has("opponent") && ctx.opponent) {
    lines.push(
      `いちばん当たったのは『${ctx.opponent.deck_info.trim() || "デッキ名の記録なし"}』`,
    );
  }
  if (has("matchup") && ctx.matchups) {
    lines.push(`いちばん勝てた相手は『${ctx.matchups.best.deck_info.trim()}』`);
  }
  if (has("winstreak") && ctx.winStreak) {
    lines.push(`最長${ctx.winStreak.streak.count}連勝`);
  }
  if (has("trophies") && ctx.trophies) {
    lines.push(trophiesLine(ctx.trophies));
  }
  if (has("memories") && ctx.memorableEvents && ctx.memorableEvents.length > 0) {
    lines.push(`思い出の大会は『${ctx.memorableEvents[0].title}』`);
  }
  if (has("events") && ctx.eventStamps && ctx.eventStamps.length > 0) {
    lines.push(`出場した大会は${totalEventStamps(ctx.eventStamps)}回`);
  }
  if (has("streak") && ctx.streak) {
    if (ctx.streakVariant === "longest") {
      lines.push(`最長${ctx.streak.longest_weeks}週連続で記録`);
    } else if (ctx.streak.current_weeks > 0) {
      lines.push(`${ctx.streak.current_weeks}週連続で記録中`);
    }
  }

  return [...lines, "", HASHTAG].join("\n");
}

// まとめてシェアの文に添える、入賞の1行。入賞があればその回数といちばん上の順位、無ければ全勝の回数
function trophiesLine(trophies: YearTrophiesType): string {
  if (trophies.total === 0) return `全勝した大会は${trophies.perfect_events}回`;

  const top = trophies.placements[0];
  return `入賞は${trophies.total}回${top ? `（${top.name} ${top.count}回）` : ""}`;
}

export function buildRecapPostText(kind: RecapCardKind, ctx: RecapPostContext): string {
  const { stat } = ctx;
  const title = periodTitle(ctx.period);
  const lines: string[] = [];

  switch (kind) {
    case "summary": {
      const record = recordText(stat.wins, stat.losses, drawCount(stat));
      lines.push(
        `${title}のふりかえり`,
        "",
        `${stat.total_matches}戦 ${record}（勝率 ${(stat.win_rate * 100).toFixed(1)}%）`,
      );
      break;
    }

    case "deck": {
      const deck = ctx.deck;
      if (!deck) return buildRecapPostText("summary", ctx);

      const draws = Math.max(0, deck.count - deck.wins - deck.losses);
      const share =
        stat.total_matches > 0 ? Math.round((deck.count / stat.total_matches) * 100) : 0;
      lines.push(
        `${title}の相棒デッキは『${deck.name.trim() || "名前のないデッキ"}』`,
        "",
        `${deck.count}戦 ${recordText(deck.wins, deck.losses, draws)}（勝率 ${(deck.win_rate * 100).toFixed(1)}%）`,
        `この期間の試合の ${share}% がこのデッキでした`,
      );
      break;
    }

    case "opponent": {
      const opponent = ctx.opponent;
      if (!opponent) return buildRecapPostText("summary", ctx);

      const denominator = ctx.opponentTotalMatches || stat.total_matches;
      lines.push(
        `${title}にいちばん当たった相手は『${opponent.deck_info.trim() || "デッキ名の記録なし"}』`,
        "",
        `${denominator}戦中 ${opponent.count}回（${(opponent.usage_rate * 100).toFixed(1)}%）`,
      );
      // 環境と比べられるときだけ、その差まで書く（この比較がこのカードの主役）
      if (ctx.envRate != null) {
        const diff = (opponent.usage_rate - ctx.envRate) * 100;
        lines.push(
          `環境全体の使用率は ${(ctx.envRate * 100).toFixed(1)}%（${diff >= 0 ? "+" : "−"}${Math.abs(diff).toFixed(1)}pt）`,
        );
      }
      break;
    }

    case "events": {
      const rows = ctx.eventStamps;
      if (!rows || rows.length === 0) return buildRecapPostText("summary", ctx);

      // カードと同じ格の順で、種類ごとの回数を並べる
      lines.push(
        `${title}${periodParticle(ctx.period)}出場した大会は${totalEventStamps(rows)}回`,
        "",
        ...rows.map((row) => `${row.star ? "★" : ""}${row.label} ${row.count}回`),
      );
      break;
    }

    case "months": {
      const peak = ctx.monthly?.peak;
      if (!ctx.monthly || !peak) return buildRecapPostText("summary", ctx);

      lines.push(
        `${title}の月ごとの対戦数`,
        "",
        `いちばん対戦したのは${peak.month}月（${peak.totalMatches}戦）`,
        `${ctx.monthly.activeMonths}か月で${stat.total_matches}戦を記録しました`,
      );
      break;
    }

    case "decklist1":
    case "decklist2":
    case "decklist3": {
      const item = ctx.deckLists?.find((deckList) => deckList.kind === kind);
      if (!item) return buildRecapPostText("deck", ctx);

      const { deck, rank } = item;
      const draws = Math.max(0, deck.count - deck.wins - deck.losses);
      lines.push(
        `${title}に${rank === 1 ? "いちばん" : `${rank}番目に`}使ったデッキは『${deck.name.trim() || "名前のないデッキ"}』`,
        "",
        `${deck.count}戦 ${recordText(deck.wins, deck.losses, draws)}（勝率 ${(deck.win_rate * 100).toFixed(1)}%）`,
      );
      break;
    }

    case "memories": {
      const events = ctx.memorableEvents;
      if (!events || events.length === 0) return buildRecapPostText("summary", ctx);

      lines.push(
        `${title}の思い出の大会`,
        "",
        ...events.map((event) => {
          const record = recordText(event.wins, event.losses, event.draws);
          // 順位のタグの名前には絵文字が付いているものがある(🥇 優勝)。そのまま載せる
          return `${event.title} ${record}${event.placement ? `（${event.placement.name}）` : ""}`;
        }),
      );
      break;
    }

    case "matchup": {
      const matchups = ctx.matchups;
      if (!matchups) return buildRecapPostText("summary", ctx);

      const line = (label: string, item: YearMatchups["best"]) =>
        `${label}は『${item.deck_info.trim()}』${recordText(item.wins, item.losses, 0)}（勝率 ${(item.win_rate * 100).toFixed(1)}%）`;
      lines.push(
        `${title}の相性`,
        "",
        line("いちばん勝てた相手", matchups.best),
        line("いちばん苦戦した相手", matchups.worst),
      );
      break;
    }

    case "winstreak": {
      const winStreak = ctx.winStreak;
      if (!winStreak) return buildRecapPostText("summary", ctx);

      const { streak, busiestDay } = winStreak;
      const range = winStreakRangeLabel(streak);
      lines.push(`${title}の最長の連勝は${streak.count}連勝`, "");
      if (range) lines.push(range);
      if (busiestDay) {
        const draws = Math.max(0, busiestDay.total_matches - busiestDay.wins - busiestDay.losses);
        lines.push(
          `いちばん対戦した日は${monthDayLabel(busiestDay.date)}（${busiestDay.total_matches}戦 ${recordText(busiestDay.wins, busiestDay.losses, draws)}）`,
        );
      }
      break;
    }

    case "trophies": {
      const trophies = ctx.trophies;
      if (!trophies || (trophies.total === 0 && trophies.perfect_events === 0)) {
        return buildRecapPostText("summary", ctx);
      }

      if (trophies.total === 0) {
        lines.push(`${title}、全勝した大会は${trophies.perfect_events}回`);
        break;
      }

      lines.push(
        `${title}の入賞は${trophies.total}回`,
        "",
        // 順位のタグの名前には絵文字が付いているものがある(🥇 優勝)。そのまま載せる
        ...trophies.placements.map((placement) => `${placement.name} ${placement.count}回`),
      );
      if (trophies.perfect_events > 0) {
        lines.push(`全勝した大会 ${trophies.perfect_events}回`);
      }
      break;
    }

    case "streak": {
      const streak = ctx.streak;
      if (!streak) return buildRecapPostText("summary", ctx);

      if (ctx.streakVariant === "longest") {
        lines.push(`最長${streak.longest_weeks}週連続で記録しました`);
        if (streak.current_weeks > 0) lines.push("", `いまは ${streak.current_weeks}週連続`);
        break;
      }

      lines.push(`${streak.current_weeks}週連続で記録中`, "");
      lines.push(
        streak.current_weeks >= streak.longest_weeks
          ? "自己ベストを更新中です"
          : `最長記録は ${streak.longest_weeks}週`,
      );
      break;
    }

    case "outro": {
      // 「今週も1戦ずつ」「9月も1戦ずつ」「2027年も1戦ずつ」「次の環境も1戦ずつ」(言い回しの選び方は periodNextLabel)
      const next = `${periodNextLabel(ctx.period)}も1戦ずつ`;
      lines.push(`${title}、${stat.total_matches}戦を記録しました`, "", next);
      break;
    }
  }

  return [...lines, "", HASHTAG].join("\n");
}

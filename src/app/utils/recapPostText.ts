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

const HASHTAG = "#バトレコ";

export type RecapCardKind =
  "summary" | "deck" | "opponent" | "events" | "streak" | "outro";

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
  // 大会スタンプの行(カードに出したもの)。カードが無い期間は undefined
  eventStamps?: EventStampRow[];
};

function recordText(wins: number, losses: number, draws: number): string {
  return `${wins}勝${losses}敗${draws > 0 ? `${draws}分` : ""}`;
}

/*
 * まとめてシェアに載せる枚数の上限。X の1ポストに付けられる画像は4枚までで、
 * それを超える枚数を Web Share で渡すと、X 側で一部が落ちるか投稿できない。
 */
export const SHARE_ALL_MAX_IMAGES = 4;

/*
 * 4枚に絞るときに残す順(上ほど残す)。
 * 締めは他のページの要約なので最初に外し、連続記録は期間の集計ではない(いま何週続いているか)
 * ので次に外す。外したページも1枚ずつのシェアからは出せる。
 */
const SHARE_ALL_PRIORITY: RecapCardKind[] = [
  "summary",
  "deck",
  "opponent",
  "events",
  "streak",
  "outro",
];

// 画面に出ている順のページから、まとめてシェアに載せるものを選ぶ。並びは画面の順のまま
export function pickShareAllKinds(kinds: RecapCardKind[]): RecapCardKind[] {
  const keep = new Set(
    [...kinds]
      .sort((a, b) => SHARE_ALL_PRIORITY.indexOf(a) - SHARE_ALL_PRIORITY.indexOf(b))
      .slice(0, SHARE_ALL_MAX_IMAGES),
  );
  return kinds.filter((kind) => keep.has(kind));
}

// まとめてシェアの説明で、外したページを呼ぶ名前
export const RECAP_CARD_LABEL: Record<RecapCardKind, string> = {
  summary: "まとめ",
  deck: "相棒デッキ",
  opponent: "相手のデッキ",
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
  if (omitted.length === 0) {
    return `${n}枚すべてを画像にして、ポスト文と一緒にシェアできます。`;
  }
  return (
    `${n}枚を画像にして、ポスト文と一緒にシェアできます。` +
    `X に載せられる画像は${SHARE_ALL_MAX_IMAGES}枚までなので、` +
    `${omitted.map((kind) => RECAP_CARD_LABEL[kind]).join("・")}のページは含めていません` +
    `（1枚ずつのシェアから出せます）。`
  );
}

/*
 * まとめてシェアするときのポスト文。
 *
 * 画像を1枚ずつ説明すると長くなるので、レポート全体の要点だけを並べる。
 * 相棒・相手・大会スタンプ・連続記録は、そのページを画像に載せるときだけ触れる
 * （画像に無いページの文が載ると、画像と食い違う）。載せるページは kinds で渡す
 * (pickShareAllKinds で4枚に絞ったもの)。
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
  if (has("events") && ctx.eventStamps && ctx.eventStamps.length > 0) {
    lines.push(`出場した大会は${totalEventStamps(ctx.eventStamps)}回`);
  }
  if (has("streak") && ctx.streak && ctx.streak.current_weeks > 0) {
    lines.push(`${ctx.streak.current_weeks}週連続で記録中`);
  }

  return [...lines, "", HASHTAG].join("\n");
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

    case "streak": {
      const streak = ctx.streak;
      if (!streak) return buildRecapPostText("summary", ctx);

      lines.push(`${streak.current_weeks}週連続で記録中`, "");
      lines.push(
        streak.current_weeks >= streak.longest_weeks
          ? "自己ベストを更新中です"
          : `最長記録は ${streak.longest_weeks}週`,
      );
      break;
    }

    case "outro": {
      // 「今週も1戦ずつ」「9月も1戦ずつ」「次の環境も1戦ずつ」(言い回しの選び方は periodNextLabel)
      const next = `${periodNextLabel(ctx.period)}も1戦ずつ`;
      lines.push(`${title}、${stat.total_matches}戦を記録しました`, "", next);
      break;
    }
  }

  return [...lines, "", HASHTAG].join("\n");
}

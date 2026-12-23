"use client";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import RecapSprites from "@app/components/organisms/Report/RecapSprites";
import { OpponentDeckUsageItemType } from "@app/types/opponent_deck_usage_stat";
import { periodPossessive, type RecapPeriod } from "@app/utils/recapPeriod";
import { MIN_MATCHUP_MATCHES, type YearMatchups } from "@app/utils/yearMatchup";

type Props = {
  period: RecapPeriod;
  // いちばん勝てた相手と、いちばん苦戦した相手(utils/yearMatchup の pickYearMatchups)
  matchups: YearMatchups;
};

const t = TONE.ocean;

// 相手のデッキ名は自由入力なので、長さに応じて字を詰める(スプライトの右の幅はおよそ 640px)
function nameFontSize(name: string): number {
  const length = [...name].length;
  if (length <= 8) return 68;
  if (length <= 11) return 56;
  if (length <= 15) return 44;
  return 36;
}

/*
 * 年のレポートの「相性」。相手のデッキごとの勝敗から、いちばん勝てた相手と
 * いちばん苦戦した相手を上下に並べる。
 *
 * 「いちばん向き合った相手」(RecapOpponentCard)は回数の話で、勝てたかどうかは言っていない。
 * こちらは勝敗の話。見出しは「得意」「苦手」と言い切らず、どちらの相手にも勝ち越している人
 * (負け越している人)にも当てはまる言い方にしている。
 */
export default function RecapMatchupCard({ period, matchups }: Props) {
  return (
    <RecapCardFrame
      tone="ocean"
      period={period}
      bottom={
        // どう選んだかがカード単体で分かるようにしておく
        <span style={{ fontSize: 26, color: t.sub }} className="font-bold">
          {MIN_MATCHUP_MATCHES}戦以上対戦した相手のデッキから選んでいます
        </span>
      }
    >
      <div className="flex flex-col" style={{ gap: 40 }}>
        <span style={{ fontSize: 44, lineHeight: 1.35, color: t.fg, opacity: 0.9 }}>
          {periodPossessive(period)}の
          <span style={{ color: t.accent }} className="font-black">
            相性
          </span>
        </span>

        <Matchup label="いちばん勝てた相手" item={matchups.best} emphasized />
        <div style={{ borderTop: `2px solid ${t.rule}` }} />
        <Matchup label="いちばん苦戦した相手" item={matchups.worst} />
      </div>
    </RecapCardFrame>
  );
}

function Matchup({
  label,
  item,
  emphasized = false,
}: {
  label: string;
  item: OpponentDeckUsageItemType;
  // 勝てた側だけ主役の色にする(上下が同じ色だと、どちらが良い話か一目で分からない)
  emphasized?: boolean;
}) {
  const name = item.deck_info.trim();
  const numberColor = emphasized ? t.accent : t.fg;

  return (
    <div className="flex flex-col" style={{ gap: 20 }}>
      <span
        style={{ fontSize: 30, letterSpacing: "0.06em", color: emphasized ? t.accent : t.sub }}
        className="font-bold"
      >
        {label}
      </span>

      <div className="flex items-center" style={{ gap: 24 }}>
        <RecapSprites sprites={item.pokemon_sprites} size={120} />
        <span
          style={{
            fontSize: nameFontSize(name),
            lineHeight: 1.15,
            letterSpacing: "-0.035em",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
          className="min-w-0 font-black"
        >
          {name}
        </span>
      </div>

      <div className="flex items-end justify-between" style={{ gap: 24 }}>
        <span
          style={{ fontSize: 96, lineHeight: 0.9, letterSpacing: "-0.03em" }}
          className="whitespace-nowrap font-black tabular-nums"
        >
          <span style={{ color: numberColor }}>{item.wins}</span>
          <Unit>勝</Unit>
          {item.losses}
          <Unit>敗</Unit>
        </span>
        <span
          style={{ fontSize: 30, color: t.sub, paddingBottom: 6 }}
          className="whitespace-nowrap font-bold tabular-nums"
        >
          勝率{" "}
          <span style={{ fontSize: 60, color: numberColor, letterSpacing: "-0.02em" }} className="font-black">
            {(item.win_rate * 100).toFixed(1)}
          </span>
          <span style={{ fontSize: 34, color: numberColor }}>%</span>
        </span>
      </div>
    </div>
  );
}

// 勝敗の数字に添える「勝」「敗」。数字より小さくして、数字を主役にする
function Unit({ children }: { children: string }) {
  return (
    <span
      style={{ fontSize: 40, letterSpacing: 0, margin: "0 16px 0 6px", color: t.sub }}
      className="font-bold"
    >
      {children}
    </span>
  );
}

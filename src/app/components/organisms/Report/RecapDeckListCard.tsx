"use client";

import { getImageProps } from "next/image";

import RecapCardFrame, { TONE } from "@app/components/organisms/Report/RecapCardFrame";
import RecapStats, { type RecapStatItem } from "@app/components/organisms/Report/RecapStats";
import RecapSprites from "@app/components/organisms/Report/RecapSprites";
import { DeckUsageItemType } from "@app/types/deck_usage_stat";
import { periodPossessive, type RecapPeriod } from "@app/utils/recapPeriod";

type Props = {
  period: RecapPeriod;
  // その期間に何番目に多く使ったデッキか(1 始まり)
  rank: number;
  deck: DeckUsageItemType;
  // レシピとして出すバージョンのデッキコード
  code: string;
};

const t = TONE.plum;

// 公式のデッキ画像(1024×512)。本文の幅(904px)いっぱいに置く
const DECK_IMAGE_WIDTH = 904;
const DECK_IMAGE_HEIGHT = 452;

// 公式サイトがデッキコードから作るデッキ画像
export function officialDeckImageUrl(code: string): string {
  return `https://www.pokemon-card.com/deck/deckView.php/deckID/${encodeURIComponent(code)}.png`;
}

// デッキ名はユーザーの自由入力なので、長さに応じて字を詰める(スプライトの右の約 620px に収める)
function deckNameFontSize(name: string): number {
  const length = [...name].length;
  if (length <= 7) return 84;
  if (length <= 10) return 62;
  if (length <= 14) return 46;
  return 36;
}

const RANK_LABEL = ["いちばん使ったデッキ", "2番目に使ったデッキ", "3番目に使ったデッキ"];

/*
 * 年のレポートの「今年のデッキ」。多く使ったデッキ1つにつき1枚で、その年の戦績とレシピを並べる。
 *
 * レシピは公式サイトのデッキ画像をそのまま置く。外部サイトの画像は書き出しで CORS に掛かるので、
 * next/image の最適化 API を通して同一オリジンにし、素の <img> で置く(RecapEventStampCard と同じ)。
 * 出すバージョンは、そのデッキでいちばん多く対戦したもの(BFF /api/users/[id]/report/year が選ぶ)。
 */
export default function RecapDeckListCard({ period, rank, deck, code }: Props) {
  const draws = Math.max(0, deck.count - deck.wins - deck.losses);
  // デッキ名が未設定の記録もあるため、空文字のまま大きく出さない
  const name = deck.name.trim() || "名前のないデッキ";

  // 表示は 904px、書き出しは @2x。元画像は 1024px なので、それより大きくは取らない(w=1080)
  const { props: image } = getImageProps({
    src: officialDeckImageUrl(code),
    alt: "",
    width: 540,
    height: 270,
  });

  const rate = (value: number) => (value * 100).toFixed(1);
  const items: RecapStatItem[] = [
    { label: "勝率", value: rate(deck.win_rate), unit: "%" },
  ];
  // 先攻・後攻は、その番で1戦もしていなければ出さない(0% と区別が付かない)
  if (deck.go_first_count > 0) {
    items.push({ label: "先攻の勝率", value: rate(deck.go_first_win_rate), unit: "%" });
  }
  if (deck.go_second_count > 0) {
    items.push({ label: "後攻の勝率", value: rate(deck.go_second_win_rate), unit: "%" });
  }

  return (
    <RecapCardFrame
      tone="plum"
      period={period}
      bottom={<RecapStats tone="plum" items={items} />}
    >
      <div className="flex flex-col" style={{ gap: 28, marginTop: -10 }}>
        <span style={{ fontSize: 40, lineHeight: 1.35, color: t.fg, opacity: 0.88 }}>
          {periodPossessive(period)}、{RANK_LABEL[rank - 1] ?? `${rank}番目に使ったデッキ`}
        </span>

        <div className="flex items-center" style={{ gap: 24 }}>
          <RecapSprites sprites={deck.pokemon_sprites} size={124} />
          <span
            style={{
              fontSize: deckNameFontSize(name),
              lineHeight: 1.1,
              letterSpacing: "-0.035em",
              color: t.accent,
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
            style={{ fontSize: 88, lineHeight: 1, letterSpacing: "-0.03em" }}
            className="whitespace-nowrap font-black tabular-nums"
          >
            <span style={{ color: t.accent }}>{deck.wins}</span>
            <RecordUnit>勝</RecordUnit>
            {deck.losses}
            <RecordUnit>敗</RecordUnit>
            {draws > 0 && (
              <>
                {draws}
                <RecordUnit>分</RecordUnit>
              </>
            )}
          </span>
          <span
            style={{ fontSize: 40, color: t.sub, paddingBottom: 6 }}
            className="shrink-0 font-bold tabular-nums"
          >
            {deck.count}戦
          </span>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.src}
          alt={`${name}のレシピ`}
          width={DECK_IMAGE_WIDTH}
          height={DECK_IMAGE_HEIGHT}
          loading="eager"
          decoding="async"
          style={{
            width: DECK_IMAGE_WIDTH,
            height: DECK_IMAGE_HEIGHT,
            borderRadius: 20,
            // 読み込むまでの間も場所を取っておく(公式の画像の地色に近い灰)
            backgroundColor: "#e4e4e7",
          }}
          className="object-cover"
        />
      </div>
    </RecapCardFrame>
  );
}

// 勝敗の数字に添える「勝」「敗」「分」。数字より小さくして、数字を主役にする
function RecordUnit({ children }: { children: string }) {
  return (
    <span
      style={{ fontSize: 38, letterSpacing: 0, margin: "0 16px 0 6px", color: t.sub }}
      className="font-bold"
    >
      {children}
    </span>
  );
}

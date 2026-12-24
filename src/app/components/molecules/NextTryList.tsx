import DeckSprites from "@app/components/molecules/DeckSprites";
import DeckSpritesSkeleton from "@app/components/molecules/Skeleton/DeckSpritesSkeleton";

import { MatchNextTryType } from "@app/types/match_next_try";

// "2026-12-20" → "12/20"。形が違えばそのまま返す
export function shortEventDate(date: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  return `${Number(m[1])}/${Number(m[2])}`;
}

function resultLabel(item: MatchNextTryType): string {
  if (item.draw_flg) return "引き分け";
  return item.victory_flg ? "勝ち" : "負け";
}

// 「12/20 ・ vs ドラパルトex ・ 負け」。相手のデッキが空なら省く
export function nextTrySourceLabel(item: MatchNextTryType): string {
  const parts = [shortEventDate(item.event_date)];
  if (item.opponents_deck_info) parts.push(`vs ${item.opponents_deck_info}`);
  parts.push(resultLabel(item));
  return parts.join(" ・ ");
}

// 「12/20 vs ドラパルトex」。相手のデッキが空なら日付だけ
export function nextTryShortSource(item: MatchNextTryType): string {
  const date = shortEventDate(item.event_date);
  return item.opponents_deck_info ? `${date} vs ${item.opponents_deck_info}` : date;
}

/*
 * 文の骨格。本物の文を見えない形で敷き、行ごとに棒を重ねる。
 * 折り返しの行数は文の長さと画面の幅で決まるので、こうしないと実体と高さがそろわない。
 * 棒は背景色で塗らずに背景画像(単色のグラデーション)で描き、行より細くする。塗ると行の高さ
 * いっぱいになり、上下の行の棒がつながって見える。
 */
function TextSkeleton({ children }: { children: string }) {
  return (
    <span className="animate-pulse bg-linear-to-r from-default-200 to-default-200 bg-[length:100%_0.75em] bg-left bg-no-repeat box-decoration-clone">
      <span className="invisible">{children}</span>
    </span>
  );
}

type Props = {
  items: MatchNextTryType[];
  // 骨格として描く。実体とまったく同じ大きさになる
  skeleton?: boolean;
};

/*
 * 対戦メモの「次に試すこと：」の一覧(表示だけ、記録詳細の NextTryNotes から使う)。
 * ホームの記録中カードは、1件ずつ横に送る NextTrySlides を使う。
 */
export default function NextTryList({ items, skeleton = false }: Props) {
  if (items.length === 0) return null;

  // 見出しは置き場所の側(記録詳細では BoardPanel)が持つ
  return (
    <ul aria-hidden={skeleton || undefined} className="flex flex-col gap-2.5">
      {items.map((item) => (
        <li key={item.match_id} className="flex items-center gap-2.5">
          {/* 相手のデッキ。対戦結果の一覧と同じく、付けていない枠は unknown で幅を揃える */}
          {skeleton ? (
            <DeckSpritesSkeleton size={40} />
          ) : (
            <DeckSprites sprites={item.pokemon_sprites} size={40} />
          )}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="whitespace-pre-wrap break-words text-sm leading-snug">
              {skeleton ? <TextSkeleton>{item.text}</TextSkeleton> : item.text}
            </span>
            <span className="text-tiny text-default-500">
              {skeleton ? (
                <TextSkeleton>{nextTrySourceLabel(item)}</TextSkeleton>
              ) : (
                nextTrySourceLabel(item)
              )}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

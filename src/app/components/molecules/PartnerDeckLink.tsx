"use client";

import Link from "next/link";
import { LuChevronRight } from "react-icons/lu";

import { KizunaLevelBar, KizunaLevelInline } from "@app/components/molecules/KizunaDeckLevel";
import KizunaDeckSprites from "@app/components/molecules/KizunaDeckSprites";
import {
  PARTNER_DECK_CARD_CLASS,
  PARTNER_DECK_SPRITE_SIZE,
  PartnerDeckPlaceholder,
} from "@app/components/molecules/PartnerDeckPlaceholder";

import { useSeededResource } from "@app/hooks/useSeededResource";

import { DeckGetAllType } from "@app/types/deck";
import { PartnerDeckType } from "@app/types/partner_deck";

import { FAVORITE_DECK_CARD_CLASS } from "@app/utils/favoriteDeckClass";
import { fetchKizunaDecks, kizunaSwrKey } from "@app/utils/kizunaClient";
import { pickPartnerDeck } from "@app/utils/partnerDeck";

type Props = {
  userId: string;
  // サーバ描画で取った相棒デッキ。undefined なら自分で取る。null は利用中のデッキが無い
  initial?: PartnerDeckType | null;
};

async function fetchPartnerDeck(userId: string): Promise<PartnerDeckType | null> {
  const [decks, kizunaDecks] = await Promise.all([
    fetch("/api/decks/all", { cache: "no-store" }).then((res) => {
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json() as Promise<DeckGetAllType>;
    }),
    // きずなだけ取れないときも、お気に入りのデッキなら灯火なしで出せる
    fetchKizunaDecks(kizunaSwrKey(userId)).catch(() => null),
  ]);

  return pickPartnerDeck(decks, kizunaDecks) ?? null;
}

/*
 * ユーザ情報パネルの相棒デッキ。押すとデッキ詳細へ移る。
 *
 * 同じデッキがデッキ一覧と違う姿に見えないよう、スプライト・灯火・きずなLv.・段階のバー・
 * お気に入りの枠は、デッキ一覧のカード(organisms/Deck/DeckCard)と同じ部品をそのまま使う。
 * この場所だけの色や灯火を作らないこと。
 *
 * どのデッキを出すかは utils/partnerDeck(お気に入り、無ければきずなLv.が最も高いデッキ)。
 *
 * 利用中のデッキが無い人・取得に失敗したときは何も出さない。パネルの主役は戦績で、
 * ここが欠けても用は足りるため、エラーの表示も取り直しのボタンも置かない。
 */
export default function PartnerDeckLink({ userId, initial }: Props) {
  const { data: deck, loading } = useSeededResource(userId, fetchPartnerDeck, initial);

  if (loading && !deck) return <PartnerDeckPlaceholder />;
  if (!deck) return null;

  const name = deck.name.trim() || "名前のないデッキ";

  return (
    <Link
      href={`/decks/${deck.id}`}
      aria-label={`相棒デッキ「${name}」の詳細を見る`}
      className={`${PARTNER_DECK_CARD_CLASS} transition-transform active:scale-[0.985] ${
        deck.favorited ? FAVORITE_DECK_CARD_CLASS : "border border-default-200"
      }`}
    >
      {/* 灯火のにじみはスプライトよりかなり広く、そのままだと枠の上下で断ち切られて見える。
          灯火の作りは一覧と同じまま、枠の縁 12px で薄れさせて中に収める。スプライトは中央の
          48px(上下 24px の余白)なので、いちばん大きく揺れても(約 8px)掛からない。
          mask は自分の箱の外も消すため、左右はにじみのぶんを padding で広げ、margin で打ち消す */}
      <div className="-mr-6 -ml-4 flex shrink-0 items-center self-stretch pr-6 pl-4 mask-y-from-[calc(100%-12px)] mask-y-to-100%">
        <KizunaDeckSprites
          sprites={deck.pokemon_sprites}
          size={PARTNER_DECK_SPRITE_SIZE}
          level={deck.level}
        />
      </div>
      {/* relative は、灯火(absolute)のにじみが文字の上に重ならないようにするため */}
      <div className="relative flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="shrink-0 rounded-full bg-amber-400/15 px-2 text-[0.625rem] leading-4 font-bold text-amber-600 dark:text-amber-400">
            相棒デッキ
          </span>
          <LuChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-default-400" />
        </div>
        <span className="truncate text-medium font-bold text-foreground">{name}</span>
        {deck.level !== null && (
          // 数値は段階名の行に添える。見出しの行に置くと、幅320pxの端末で右へはみ出す
          <KizunaLevelBar
            level={deck.level}
            trailing={<KizunaLevelInline level={deck.level} />}
          />
        )}
      </div>
    </Link>
  );
}

"use client";

import { Ref, useEffect, useMemo, useRef, useState } from "react";

import { Chip } from "@heroui/react";
import { Skeleton } from "@heroui/react";
import { Image } from "@heroui/react";

import { ModalContent, ModalBody, useDisclosure } from "@heroui/react";

import { Modal } from "@app/components/atoms/AppModal";
import FetchError from "@app/components/molecules/FetchError";

import { fetchDeckCardList } from "@app/utils/deckcard";
import { useInView } from "@app/hooks/useInView";
import { useSeededResource } from "@app/hooks/useSeededResource";

import { DeckCardType, CardType } from "@app/types/deckcard";
import { H_SCROLL_ROW } from "@app/utils/hScrollRow";

/*
 * デッキコードごとのカード一覧を、差分の部品どうしで使い回す。
 *
 * バージョン一覧(DisplayDeckCodes)は隣り合うバージョンの差分を並べるので、
 * 1つのコードが「今のバージョン」と「1つ前のバージョン」として2回現れる。部品ごとに取ると
 * 同じ一覧を2回ずつ、全バージョンぶん一度に取りに行き、バージョンが十数個あるデッキでは
 * nginx の流量制限(deckcards: 1 秒 1 回・連続 30 回まで)に当たって差分が取得失敗になっていた
 * (本番で 2026-11-15〜12-13 に 1,363 本が 429)。
 * デッキコードの中身は変わらないので、取得中・取得済みの Promise を持っておけば足りる。
 * 失敗したものは捨てて、「再読み込み」で取り直せるようにする。
 */
const LIST_CACHE_LIMIT = 100;
const listCache = new Map<string, Promise<DeckCardType[]>>();

function fetchDeckCardListShared(code: string): Promise<DeckCardType[]> {
  const cached = listCache.get(code);
  if (cached) return cached;

  const request = fetchDeckCardList(code);
  listCache.set(code, request);
  request.catch(() => {
    if (listCache.get(code) === request) listCache.delete(code);
  });
  // 古いものから捨てる(Map は入れた順に並ぶ)
  if (listCache.size > LIST_CACHE_LIMIT) {
    const oldest = listCache.keys().next().value;
    if (oldest !== undefined) listCache.delete(oldest);
  }

  return request;
}

function makeCardKey(card: DeckCardType): string {
  const attacks = Array.isArray(card.attacks) ? card.attacks : [];

  return [
    card.card_name ?? "",
    card.ability ?? "",
    [...attacks].sort().join(","), // 順序差吸収
  ].join("||");
}

function toCardCountMap(cards: DeckCardType[] = []) {
  const map = new Map<string, { card: DeckCardType; count: number }>();

  for (const card of cards) {
    const key = makeCardKey(card);
    const current = map.get(key);

    if (current) {
      current.count += card.card_count ?? 1;
    } else {
      map.set(key, {
        card,
        count: card.card_count ?? 1,
      });
    }
  }

  return map;
}

function diffByContentWithCount(a: DeckCardType[], b: DeckCardType[]): DeckCardType[] {
  const aMap = toCardCountMap(a);
  const bMap = toCardCountMap(b);

  const result: DeckCardType[] = [];

  for (const [key, { card, count }] of aMap) {
    const bCount = bMap.get(key)?.count ?? 0;
    const diffCount = count - bCount;

    if (diffCount > 0) {
      result.push({
        ...card,
        card_count: diffCount,
      });
    }
  }

  return result;
}

type Props = {
  current_code: string;
  // 比較対象。空文字なら差分を出さない
  previous_code: string;
};

// 差分の骨格。デッキ詳細の骨格(DeckVersionPanelSkeleton)でも使う
export function DeckCardDiffSkeleton({ ref }: { ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="flex flex-col gap-3" aria-busy="true">
      <div className="pb-0.5 pr-0">
        <div className="font-bold text-tiny pb-1">追加されたカード</div>
        <div className={`pl-1 pb-1 flex flex-nowrap gap-1 ${H_SCROLL_ROW}`}>
          <div className="shrink-0">
            <Skeleton className="h-5.5 w-20 rounded-2xl" />
          </div>
          <div className="shrink-0">
            <Skeleton className="h-5.5 w-26 rounded-2xl" />
          </div>
          <div className="shrink-0">
            <Skeleton className="h-5.5 w-18 rounded-2xl" />
          </div>
        </div>
      </div>
      <div className="pb-0.5 pr-0">
        <div className="font-bold text-tiny pb-1">削除されたカード</div>
        <div className={`pl-1 pb-1 flex flex-nowrap gap-1 ${H_SCROLL_ROW}`}>
          <div className="shrink-0">
            <Skeleton className="h-5.5 w-16 rounded-2xl" />
          </div>
          <div className="shrink-0">
            <Skeleton className="h-5.5 w-22 rounded-2xl" />
          </div>
          <div className="shrink-0">
            <Skeleton className="h-5.5 w-28 rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DeckCardDiff({ current_code, previous_code }: Props) {
  /*
   * 画面に近づいてから取る。バージョン一覧は全バージョンの差分を一度に並べるので、
   * 見えていないぶんまで取ると、バージョンの多いデッキでは開いた瞬間に数十本が飛ぶ。
   * モーダルの中では、スクロールの箱の外にある要素は rootMargin を足しても交差しないため、
   * 実際に見えた時点で取り始める(それまでは骨格を出しておく)。
   */
  const rootRef = useRef<HTMLDivElement>(null);
  const inView = useInView(rootRef);
  const enabled = inView && !!current_code && !!previous_code;

  // 現在バージョン・直前バージョンのカード一覧。それぞれ失敗したほうだけ retry で取り直す
  const {
    data: currentDeckCardList,
    loading: loading1,
    error: currentError,
    retry: loadCurrent,
  } = useSeededResource(enabled ? current_code : undefined, fetchDeckCardListShared);
  const {
    data: previousDeckCardList,
    loading: loading2,
    error: previousError,
    retry: loadPrevious,
  } = useSeededResource(enabled ? previous_code : undefined, fetchDeckCardListShared);

  // 追加・削除されたカード
  const diff = useMemo(
    () =>
      currentDeckCardList && previousDeckCardList
        ? {
            added: diffByContentWithCount(currentDeckCardList, previousDeckCardList),
            removed: diffByContentWithCount(previousDeckCardList, currentDeckCardList),
          }
        : null,
    [currentDeckCardList, previousDeckCardList],
  );

  // 差分に出たカードの画像を先読みしておく(タップして拡大したときに画像の到着を待たせない)。
  // 以前は両方の一覧の全カード(1つの差分で数十枚)を先読みしていた
  useEffect(() => {
    if (!diff) return;
    const urls = new Set([...diff.added, ...diff.removed].map((c) => c.image_url));
    urls.forEach((url) => {
      if (!url) return;
      const img = new window.Image();
      img.src = url;
    });
  }, [diff]);

  const [card, setCard] = useState<CardType>();
  const {
    isOpen: isOpenForShowCardModal,
    onOpen: onOpenForShowCardModal,
    onOpenChange: onOpenChangeForShowCardModal,
  } = useDisclosure();

  if (!current_code || !previous_code) return;

  // 見えるまでと取得中は骨格。観測用の ref はこの箱に付ける。
  // 見えた直後の1回の描画は、取得の effect がまだ走っておらず loading も data も無いので、
  // 失敗していない限り骨格のままにする(一瞬中身が消えて高さが縮まないように)
  if (!enabled || loading1 || loading2 || (!diff && !currentError && !previousError)) {
    return <DeckCardDiffSkeleton ref={rootRef} />;
  }

  if (currentError) {
    return <FetchError onRetry={loadCurrent} compact />;
  }

  if (previousError) {
    return <FetchError onRetry={loadPrevious} compact />;
  }

  if (!diff) return;

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="pb-0.5 pr-0">
          <div className="font-bold text-tiny pb-1">追加されたカード</div>
          <div className={`pl-1 flex flex-nowrap gap-1 ${H_SCROLL_ROW}`}>
            {diff.added.map(
              (deckcard, index) => (
                <div
                  key={index}
                  className="shrink-0"
                  onClick={() => {
                    setCard(deckcard);
                    onOpenForShowCardModal();
                  }}
                >
                  <Chip
                    size="sm"
                    radius="md"
                    color="success"
                    variant="bordered"
                    className="border-1.5 text-foreground"
                  >
                    <small className="font-bold">
                      {deckcard.card_name}: {deckcard.card_count}
                    </small>
                  </Chip>
                </div>
              ),
            )}
          </div>
        </div>
        <div className="pb-0.5 pr-0">
          <div className="font-bold text-tiny pb-1">削除されたカード</div>
          <div className={`pl-1 flex flex-nowrap gap-1 ${H_SCROLL_ROW}`}>
            {diff.removed.map(
              (deckcard, index) => (
                <div
                  key={index}
                  className="shrink-0"
                  onClick={() => {
                    setCard(deckcard);
                    onOpenForShowCardModal();
                  }}
                >
                  <Chip
                    size="sm"
                    radius="md"
                    color="danger"
                    variant="bordered"
                    className="border-1.5 text-foreground"
                  >
                    <small className="font-bold">
                      {deckcard.card_name}: {deckcard.card_count}
                    </small>
                  </Chip>
                </div>
              ),
            )}
          </div>
        </div>
      </div>

      <Modal
        isOpen={isOpenForShowCardModal}
        size={"sm"}
        placement="center"
        hideCloseButton
        onOpenChange={onOpenChangeForShowCardModal}
        classNames={{
          base: "sm:max-w-full bg-transparent shadow-none border-none",
        }}
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalBody>
                <Image
                  radius="none"
                  shadow="none"
                  alt={card?.card_name}
                  src={card?.image_url}
                  onClick={onClose}
                  className="rounded-[20px] cursor-pointer"
                />
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}

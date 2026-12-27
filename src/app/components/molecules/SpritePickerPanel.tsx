"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import useSWR from "swr";

import { Input } from "@heroui/react";

import { CgSearch } from "react-icons/cg";
import { LuX } from "react-icons/lu";

import { scrollIntoViewAfterKeyboard } from "@app/utils/keyboard";
import { matchesSearch } from "@app/utils/searchText";

import { PokemonSpriteType } from "@app/types/pokemon_sprite";
import PokemonSprite from "@app/components/atoms/PokemonSprite";
import { H_SCROLL_ROW } from "@app/utils/hScrollRow";

// ポケモンを2体まで選ぶための共通パネル。
// 2枠をタップで切り替え、検索または一覧からそれぞれに割り当てる。
// きずな試算のQ0と、対戦記録のアイコン選択モーダルで共有している。

// 一度に描画する候補数の上限。全件（1000体超）を並べると描画が重く、
// 目的のポケモンも見つけにくいため、この件数を超える分は検索で辿らせる。
const MAX_VISIBLE = 24;


export type SpriteSlot = 1 | 2;

export type SpritePickerAccent = "amber" | "primary";

// アクセント色。Tailwind はソース上の文字列としてクラス名を収集するため、
// 色名を変数から組み立てず、完成したクラス名のまま持つ。
const ACCENT_CLASSES: Record<
  SpritePickerAccent,
  {
    slotActive: string;
    slotIdle: string;
    optionSelected: string;
    optionIdle: string;
    moreButton: string;
  }
> = {
  amber: {
    slotActive: "border-amber-500 bg-amber-500/10",
    slotIdle: "border-default-200 hover:border-amber-400",
    optionSelected: "border-amber-500 bg-amber-500/10",
    optionIdle: "border-default-200 hover:border-amber-400 hover:bg-amber-500/5",
    moreButton: "hover:border-amber-400 hover:text-amber-500",
  },
  primary: {
    slotActive: "border-primary bg-primary/10",
    slotIdle: "border-default-200 hover:border-primary/60",
    optionSelected: "border-primary bg-primary/10",
    optionIdle: "border-default-200 hover:border-primary/60 hover:bg-primary/5",
    moreButton: "hover:border-primary/60 hover:text-primary",
  },
};

async function fetcher(url: string): Promise<PokemonSpriteType[]> {
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  // 失敗レスポンスのボディをそのまま返すと、配列前提の絞り込み（filter）がレンダー中に
  // 例外になりページ全体が落ちる。取得できなかったことはSWRのerrorとして扱う。
  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  return res.json();
}

type Props = {
  sprite1: PokemonSpriteType | null;
  sprite2: PokemonSpriteType | null;
  onSelect: (slot: SpriteSlot, sprite: PokemonSpriteType | null) => void;
  /** 選択中の枠・候補のハイライト色。既定 amber */
  accent?: SpritePickerAccent;
  /** 開いた直後に選択対象にする枠。既定 1枚目 */
  initialActiveSlot?: SpriteSlot;
  slot1Hint?: string;
  slot2Hint?: string;
};

export default function SpritePickerPanel({
  sprite1,
  sprite2,
  onSelect,
  accent = "amber",
  initialActiveSlot = 1,
  slot1Hint = "1体目",
  slot2Hint = "2体目（任意）",
}: Props) {
  const [query, setQuery] = useState("");
  const [activeSlot, setActiveSlot] = useState<SpriteSlot>(initialActiveSlot);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // 候補が実際に画面からはみ出しているか。数件しか該当しないときや広い画面で
  // 「横にスクロール」と案内すると、存在しない操作を促すことになるため実測する。
  const [canScrollList, setCanScrollList] = useState(false);

  const colors = ACCENT_CLASSES[accent];

  // 呼び出し側が「タップされた枠」を指定して開き直すことがあるため、変化に追従する。
  // effect で追従すると古い枠での描画が一度挟まるので、前回の指定を控えておき描画中に切り替える
  const [prevInitialActiveSlot, setPrevInitialActiveSlot] = useState(initialActiveSlot);
  if (prevInitialActiveSlot !== initialActiveSlot) {
    setPrevInitialActiveSlot(initialActiveSlot);
    setActiveSlot(initialActiveSlot);
  }

  // /api/pokemon-sprites は認証不要のため、非会員向けのページからも取得できる。
  const { data, error, isLoading } = useSWR<PokemonSpriteType[], Error>(
    "/api/pokemon-sprites",
    fetcher,
  );

  const isSearching = query.trim().length > 0;

  // 絞り込み結果（上限なし）。表示は MAX_VISIBLE 件までに切る。
  const matched = useMemo(() => {
    if (!data) return [];
    if (!isSearching) return data;

    return data.filter((sprite) => matchesSearch(query, [sprite.name]));
  }, [data, query, isSearching]);

  const candidates = matched.slice(0, MAX_VISIBLE);
  const hasMore = matched.length > MAX_VISIBLE;

  // 候補の件数・画面幅のどちらが変わってもはみ出しは変わるので、両方を見る
  useEffect(() => {
    const el = listRef.current;
    if (!el) {
      setCanScrollList(false);
      return;
    }

    const update = () => setCanScrollList(el.scrollWidth > el.clientWidth + 1);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);

    return () => observer.disconnect();
    // 件数が同じでも候補の中身（名前の長さ）が変われば溢れは変わるため query も見る
  }, [candidates.length, query, isSearching, error, isLoading]);

  // 検索語が変わると候補は総入れ替えになる。前の検索でスクロールした位置が残っていると
  // 新しい候補の先頭が画面外から始まってしまうため、行の頭に戻す。
  useEffect(() => {
    listRef.current?.scrollTo({ left: 0 });
  }, [query]);

  const slots: { slot: SpriteSlot; sprite: PokemonSpriteType | null; hint: string }[] = [
    { slot: 1, sprite: sprite1, hint: slot1Hint },
    { slot: 2, sprite: sprite2, hint: slot2Hint },
  ];

  const handlePick = (sprite: PokemonSpriteType) => {
    onSelect(activeSlot, sprite);

    // 選んだら検索語を消し、次の1体を最初から探せる状態に戻す
    setQuery("");

    // 1体目を選んだら、2体目が空ならそのまま続けて選べるようにする
    if (activeSlot === 1 && !sprite2) setActiveSlot(2);
  };

  const spriteButtonClass = (sprite: PokemonSpriteType) => {
    const isSelected = sprite1?.id === sprite.id || sprite2?.id === sprite.id;

    return `flex w-full flex-col items-center gap-1 rounded-xl border px-1 py-2 transition-colors ${
      isSelected ? colors.optionSelected : colors.optionIdle
    }`;
  };

  // 候補エリア下段に出す補足文。どの状態でも2行以内に収まる文言にしておき、
  // 高さは下段の min-h-8（2行ぶん）で揃える。
  const listHint = error ? (
    "時間をおいて再度お試しください。"
  ) : isLoading ? null : candidates.length === 0 ? (
    isSearching ? "ひらがな・カタカナのどちらでも探せます。" : null
  ) : isSearching ? (
    hasMore ? (
      <>
        {matched.length}体が該当（先頭{MAX_VISIBLE}体を表示）。
        <br />
        {/* 幅の狭い端末（320px）でも2行目が折り返さない長さにする。3行になると
            他の状態と高さが揃わず、候補が入れ替わるたびに枠が伸び縮みしてしまう。 */}
        {canScrollList
          ? "横スクロールで選ぶか、絞り込んでください。"
          : "もう少し入力すると絞り込めます。"}
      </>
    ) : (
      <>
        {matched.length}体が該当しました。
        {canScrollList && "横にスクロールして選べます。"}
      </>
    )
  ) : (
    <>
      {canScrollList && (
        <>
          横にスクロールして選べます。
          <br />
        </>
      )}
      ほかのポケモンは検索から探してください。
    </>
  );

  const spriteButtonContent = (sprite: PokemonSpriteType) => (
    <>
      <PokemonSprite id={sprite.id} size={40} />
      <span className="w-full truncate px-0.5 text-center text-[0.625rem] leading-tight text-default-500">
        {sprite.name}
      </span>
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      {/* 選択中の2枠。タップで入力先を切り替える */}
      <div className="flex items-stretch gap-3">
        {slots.map(({ slot, sprite, hint }) => {
          const isActive = activeSlot === slot;

          return (
            // min-w-0: flex の子は既定で min-width:auto となり、中身（長いポケモン名）より
            // 小さくなれない。指定しないと truncate が効かず、枠がページ幅を押し広げる。
            <div key={slot} className="relative min-w-0 flex-1">
              <button
                type="button"
                aria-pressed={isActive}
                aria-label={`${hint}のポケモンを選ぶ`}
                onClick={() => setActiveSlot(slot)}
                className={`flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 px-3 py-3 transition-colors ${
                  isActive ? colors.slotActive : colors.slotIdle
                }`}
              >
                <span className="flex h-14 w-14 items-center justify-center">
                  {sprite ? (
                    <PokemonSprite id={sprite.id} size={56} />
                  ) : (
                    <span className="text-tiny text-default-400">未選択</span>
                  )}
                </span>
                <span className="w-full truncate text-center text-xs font-bold">
                  {sprite ? sprite.name : hint}
                </span>
              </button>

              {sprite && (
                <button
                  type="button"
                  aria-label={`${hint}の選択を解除`}
                  onClick={() => onSelect(slot, null)}
                  className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-default-200 bg-content1 text-default-500 transition-colors hover:text-danger"
                >
                  <LuX className="text-sm" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* classNames.input の text-base(16px) は必須。
          iOS Safari はフォントサイズが16px未満の入力欄にフォーカスすると
          自動でページを拡大してしまうため、16px以上にして拡大を防ぐ。 */}
      <Input
        ref={searchInputRef}
        value={query}
        onValueChange={setQuery}
        onFocus={(e) => scrollIntoViewAfterKeyboard(e.currentTarget)}
        placeholder="ポケモンの名前を入力（ひらがな可）"
        startContent={<CgSearch className="shrink-0 text-lg text-default-400" />}
        isClearable
        onClear={() => setQuery("")}
        // キーボードの確定キーを「検索」にする(絞り込みのキーワード欄と同じ)
        enterKeyHint="search"
        aria-label="ポケモンを検索"
      />

      {/* 候補エリア。取得失敗・読み込み中・0件・候補ありのどの状態でも高さが変わらないよう、
          上段（候補列）と下段（補足文）それぞれに最低高さを持たせている。ここが縮むと、
          モーダル（placement="center"）では全体が上下に跳ね、きずな試算のページでは
          下のデッキ名入力がせり上がってしまう。 */}
      <div className="flex flex-col gap-2">
        {/* 上段: 候補列と、候補を出せないときの案内。min-h-20（80px）は
            候補ボタン1列ぶんの実測値（79px）に合わせた高さで、ul 側にも同じ値を入れて揃える。 */}
        {error ? (
          <p className="flex min-h-20 items-center justify-center text-center text-sm text-danger">
            <span>ポケモンの取得に失敗しました。</span>
          </p>
        ) : isLoading ? (
          <p className="flex min-h-20 items-center justify-center text-center text-sm text-default-500">
            <span>読み込んでいます...</span>
          </p>
        ) : candidates.length === 0 ? (
          <p className="flex min-h-20 items-center justify-center text-center text-sm text-default-500">
            {isSearching ? (
              // 長い検索語をそのまま出すと枠からはみ出して高さが動くため、2行で打ち切る
              <span className="line-clamp-2 break-all">
                「{query.trim()}」に一致するポケモンはいませんでした。
              </span>
            ) : (
              <span>選べるポケモンが見つかりませんでした。</span>
            )}
          </p>
        ) : (
          // 検索中かどうかに関わらず1列。横スクロールで MAX_VISIBLE 体まで辿れる。
          // (検索結果をグリッドで積むと縦に伸びて、キーボード表示中に候補が隠れる)
          <ul
            ref={listRef}
            className={`-mx-1 flex min-h-20 snap-x gap-2 ${H_SCROLL_ROW} px-1 pb-1`}
          >
            {candidates.map((sprite) => (
              <li key={sprite.id} className="w-20 shrink-0 snap-start">
                <button
                  type="button"
                  aria-pressed={sprite1?.id === sprite.id || sprite2?.id === sprite.id}
                  onClick={() => handlePick(sprite)}
                  className={spriteButtonClass(sprite)}
                >
                  {spriteButtonContent(sprite)}
                </button>
              </li>
            ))}

            {/* MAX_VISIBLE の先は検索でしか辿れないことを、列の終端で明示する */}
            {hasMore && !isSearching && (
              <li className="w-24 shrink-0 snap-start">
                <button
                  type="button"
                  onClick={() => searchInputRef.current?.focus()}
                  className={`flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-default-300 px-2 py-2 text-default-500 transition-colors ${colors.moreButton}`}
                >
                  <CgSearch className="text-xl" />
                  <span className="text-[0.625rem] leading-tight">
                    ほか{matched.length - MAX_VISIBLE}体は
                    <br />
                    検索から
                  </span>
                </button>
              </li>
            )}
          </ul>
        )}

        {/* 下段: 補足文。<br /> を効かせるため、中身は必ず1つの span にまとめる
            （flex の直下ではテキストノードごとに項目が分かれて改行が無視される）。 */}
        <p className="flex min-h-8 items-center justify-center text-center text-xs text-default-500">
          <span>{listHint}</span>
        </p>
      </div>
    </div>
  );
}

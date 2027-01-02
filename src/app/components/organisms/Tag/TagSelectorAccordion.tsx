"use client";

import { useEffect, useRef, useState, type Key } from "react";

import { Accordion, AccordionItem } from "@heroui/react";
import { LuTag } from "react-icons/lu";

import TagSelector from "@app/components/organisms/Tag/TagSelector";

import { useAccordionMotion } from "@app/hooks/useAccordionMotion";
import { useFollowExpansion } from "@app/hooks/useFollowExpansion";

import { TagPresetCategory, TagType } from "@app/types/tag";
import { focusTriggerOnPress } from "@app/utils/accordionFocus";

type Props = {
  selectedTagIds: string[];
  onChange: (tagIds: string[]) => void;
  title?: string;
  // 別枠で見せるプリセットタグの群(TagSelector にそのまま渡す)。
  presetCategory?: TagPresetCategory;
  // 付与先のレスポンスに入っているタグの実体(TagSelector にそのまま渡す)。
  knownTags?: TagType[];
  onManageModeChange?: (managing: boolean) => void;
  /*
   * 開いても、置いたモーダルの大きさを変えない。中身に合わせて高さの決まるモーダルで、
   * 本文(スクロールする箱)のいちばん下に置くときに付ける。
   *
   * 付けないと、開いたぶん本文が伸びてモーダルごと大きくなり、中央に置いたモーダルでは
   * 見出しと下のボタンが開閉のたびに上下へ動く。
   *
   * 場所は閉じた見出しのぶんだけ取り、開いた中身はその下へはみ出させる。はみ出しは本文の
   * 高さには入らず、スクロールできる量には入るので、本文の中で送って見る形になる。
   * 下に続くものがあると重なるので、最後に置くところでだけ使う。
   */
  keepsModalSize?: boolean;
};

const ITEM_KEY = "tags";

// タグ付与を、たたんだ状態のアコーディオンに入れて置くためのラッパ。
// デッキ登録・新バージョン作成のように、普段はタグ欄を隠しておきたい場所で使う。
// 付与済みの件数を見出しに出すので、開かなくても付けたかどうかが分かる。
export default function TagSelectorAccordion({
  selectedTagIds,
  onChange,
  title = "タグを付ける",
  presetCategory,
  knownTags,
  onManageModeChange,
  keepsModalSize = false,
}: Props) {
  const heading =
    selectedTagIds.length > 0 ? `${title}（${selectedTagIds.length}）` : title;

  const motionProps = useAccordionMotion();

  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { follow, stop } = useFollowExpansion(rootRef);
  // HeroUI(@react-types)の Key は string | number で React の Key(bigint を含む)とは
  // 別物なので、そのまま持つと selectedKeys に渡せない。文字列に寄せて保持する。
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => new Set());
  // 中身(タグ候補チップ群と入力欄)をマウント済みにしてよいか。
  const [isContentReady, setIsContentReady] = useState(false);

  const isOpen = openKeys.has(ITEM_KEY);

  // 中身の初回マウントを、アコーディオンを開く前のアイドル時間に前倒ししておく。
  //
  // TagSelector は入力欄に加えてタグ候補チップを最大80個描画し、初回マウント時に
  // タグ一覧(/api/tags, /api/tags/presets)の取得も走る。これを展開と同時にやると、
  // その描画と取得でメインスレッドが埋まって高さアニメーションの出だしが遅れ、
  // 「押してからワンテンポ置いて開く」ように見える。取得が後から返ることで
  // 展開し終えた後に高さが変わってしまう問題もある。
  //
  // モーダル表示自体を重くしないよう、マウント直後ではなくアイドル時に回す。
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setIsContentReady(true), {
        timeout: 1000,
      });
      return () => window.cancelIdleCallback(id);
    }

    // requestIdleCallback が無い環境(主に Safari の古い版)向けのフォールバック。
    const id = window.setTimeout(() => setIsContentReady(true), 300);
    return () => window.clearTimeout(id);
  }, []);

  const handleSelectionChange = (keys: "all" | Set<Key>) => {
    const next =
      keys === "all"
        ? new Set([ITEM_KEY])
        : new Set(Array.from(keys, (key) => String(key)));
    setOpenKeys(next);
    stop();

    if (!next.has(ITEM_KEY)) return;

    // アイドル待ちが終わる前に開かれた場合に備えて、ここでも中身を出す。
    setIsContentReady(true);

    follow();
  };

  const accordion = (
    // はみ出したぶんには本文の下の余白が付かないので、開いた下端がフッターに貼り付かないよう自前で持つ
    <div ref={rootRef} className={keepsModalSize ? "pb-1" : undefined}>
      <Accordion
        isCompact
        className="px-0"
        itemClasses={{
          base: "rounded-lg px-3 bg-default-100",
          trigger: "py-2",
          title: "text-tiny font-bold text-default-600",
          indicator: "text-default-500",
          content: "pt-0 pb-2.5",
        }}
        selectedKeys={openKeys}
        onSelectionChange={handleSelectionChange}
      >
        <AccordionItem
          key={ITEM_KEY}
          // 中身をマウントしたままにして、展開時の仕事を高さアニメーションだけにする。
          keepContentMounted
          motionProps={motionProps}
          onPress={focusTriggerOnPress}
          aria-label={title}
          title={heading}
          startContent={<LuTag className="text-sm text-primary" />}
        >
          {/* たたんでいる間は高さ0で見えないだけでDOMには残るので、
              inert でフォーカス・支援技術の対象から外す。
              これが無いと閉じているタグ入力欄にTabで入り込める。 */}
          <div ref={contentRef} inert={!isOpen}>
            {isContentReady && (
              <TagSelector
                selectedTagIds={selectedTagIds}
                onChange={onChange}
                showLabel={false}
                presetCategory={presetCategory}
                knownTags={knownTags}
                onManageModeChange={onManageModeChange}
              />
            )}
          </div>
        </AccordionItem>
      </Accordion>
    </div>
  );

  // h-8 は閉じた見出しの高さ(上下の余白 py-2 + 文字の1行)
  return keepsModalSize ? <div className="h-8 shrink-0">{accordion}</div> : accordion;
}

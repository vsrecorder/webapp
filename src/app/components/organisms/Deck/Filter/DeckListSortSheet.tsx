"use client";

import { Fragment } from "react";

import { ModalBody, ModalContent, ModalHeader } from "@heroui/react";

import { LuCheck } from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";

import { DECK_LIST_SORT_OPTIONS, DeckListSort } from "@app/utils/deckListPrefs";
import { navigateAfterModalClose } from "@app/utils/modalHistory";

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
  // いまの並び順
  sort: DeckListSort;
  onChange: (sort: DeckListSort) => void;
};

/*
 * 文節ごとに分けた文を、文節の切れ目でだけ折れるように並べる(親に break-keep を付けて使う)。
 * 幅 320px の画面で、行の長さをそろえる指定(text-balance)が「デ/ッキ」と語の途中で折っていた
 */
function Phrases({ parts }: { parts: readonly string[] }) {
  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/*
 * デッキ一覧の並び順を選ぶシート(下から出るモーダル)。
 *
 * 選んだらその場で閉じて反映する(「この条件で表示」は置かない。選択肢が1つ選ぶだけなので)。
 * 反映は、閉じたことによる履歴の巻き戻しが着地してからにする(navigateAfterModalClose)。
 * 並びを変えると一覧を丸ごと作り直すので、閉じる動きと重ねるとシートが引っかかって見える。
 * 絞り込みのシート(DeckListFilterSheet)と同じく、一覧(Decks)の外に置くこと(一覧は並びが変わると作り直される)。
 */
export default function DeckListSortSheet({ isOpen, onOpenChange, onClose, sort, onChange }: Props) {
  const attachHeader = useModalDragToClose(onClose);

  const select = (next: DeckListSort) => {
    onClose();
    if (next !== sort) navigateAfterModalClose(() => onChange(next));
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onClose={onClose}
      placement="bottom"
      hideCloseButton
      // 横向きの小さなスマホ(高さ 320px)では収まらないので、本文の中で送る。見出し(下へ引いて閉じる所)は動かさない
      scrollBehavior="inside"
      classNames={{ base: "max-h-[calc(100%-1rem)]" }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader ref={attachHeader} className="flex flex-col gap-1 cursor-grab touch-none">
              <div className="mx-auto mb-1.5 h-1 w-32 rounded-full bg-default-300" />
              <span>デッキの並び順</span>
            </ModalHeader>

            <ModalBody className="flex flex-col gap-2 pb-6">
              <div role="radiogroup" aria-label="デッキの並び順" className="flex flex-col gap-2">
                {DECK_LIST_SORT_OPTIONS.map((option) => {
                  const selected = option.value === sort;
                  return (
                    <button
                      key={option.value || "default"}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => select(option.value)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left active:opacity-70 ${
                        selected ? "border-primary bg-default-100" : "border-default-200"
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={`text-sm font-bold ${selected ? "text-primary" : ""}`}>{option.label}</span>
                        <span className="text-balance break-keep text-tiny text-default-500">
                          <Phrases parts={option.note} />
                        </span>
                      </span>
                      {/* 選んでいない行でも場所を取り、行ごとに文字の幅が変わらないようにする */}
                      <LuCheck aria-hidden className={`shrink-0 text-lg text-primary ${selected ? "" : "invisible"}`} />
                    </button>
                  );
                })}
              </div>
              {/* text-balance: 折り返すときに、最後の行に2〜3文字だけ残さない */}
              <p className="text-balance break-keep text-tiny text-default-400">
                <Phrases
                  parts={["利用中のデッキでは、", "お気に入りのデッキは", "どの並びでも", "先頭に出ます"]}
                />
              </p>
            </ModalBody>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

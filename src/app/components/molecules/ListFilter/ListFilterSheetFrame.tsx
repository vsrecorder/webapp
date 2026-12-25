"use client";

import { ReactNode } from "react";

import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";

import { Modal } from "@app/components/atoms/AppModal";
import { useModalDragToClose } from "@app/hooks/useModalDragToClose";
import { scrollEdgeFadeStyle, useScrollEdges } from "@app/hooks/useScrollEdges";

type Props = {
  isOpen: boolean;
  onOpenChange: () => void;
  onClose: () => void;
  // 見出し(「記録を絞り込む」など)
  title: string;
  // 「条件をクリア」(下書きを空にする)
  onClear: () => void;
  // 「この条件で表示」
  onApply: () => void;
  isApplyDisabled?: boolean;
  // 条件の節(Section)を並べる
  children: ReactNode;
};

/*
 * 一覧の絞り込みのシートの枠(下から出るモーダル・見出し・「条件をクリア」・「この条件で表示」)。
 * 記録一覧とデッキ一覧で共通。中の条件の節と、下書きの持ち方は呼び出し側が受け持つ。
 */
export default function ListFilterSheetFrame({
  isOpen,
  onOpenChange,
  onClose,
  title,
  onClear,
  onApply,
  isApplyDisabled = false,
  children,
}: Props) {
  const attachHeader = useModalDragToClose(onClose);

  // 本文はシートの高さに収まらないとスクロールする。先がある側の端をフェードさせ、
  // 下に続きがあるときはボタンの上に影を付けて、まだ項目があることを見せる
  const [bodyRef, bodyEdges] = useScrollEdges<HTMLDivElement>("y");

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onClose={onClose}
      placement="bottom"
      scrollBehavior="inside"
      hideCloseButton
      /*
       * 高さは中身によらず固定する(画面の高さから上の余白を引いた高さ。大きな画面では 52rem まで)。
       * 中身で決めると、期間の欄の出し入れや、タグの選択肢が後から届いたときにシートの高さが変わる。
       * スマホでは中身がこの高さを超えるので、固定しても空白はほぼ出ない。
       */
      className="h-[min(calc(100%_-_8rem),52rem)]"
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader ref={attachHeader} className="flex flex-col gap-1 cursor-grab touch-none">
              <div className="mx-auto mb-1.5 h-1 w-32 rounded-full bg-default-300" />
              <div className="flex items-center justify-between gap-2">
                <span>{title}</span>
                <button
                  type="button"
                  onClick={onClear}
                  className="shrink-0 rounded-full bg-default-100 px-3 py-1 text-tiny font-bold text-default-600 active:opacity-70"
                >
                  条件をクリア
                </button>
              </div>
            </ModalHeader>

            <ModalBody ref={bodyRef} style={scrollEdgeFadeStyle("y", bodyEdges, 40)} className="flex flex-col gap-5 pb-4">
              {children}
            </ModalBody>

            <ModalFooter
              className={`pt-2 transition-shadow ${
                bodyEdges.end ? "shadow-[0_-10px_12px_-10px_rgba(0,0,0,0.18)]" : ""
              }`}
            >
              <Button
                color="primary"
                radius="full"
                fullWidth
                className="font-bold"
                isDisabled={isApplyDisabled}
                onPress={onApply}
              >
                この条件で表示
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

/*
 * 閉じるアニメーション(0.3秒)の間、全画面を覆う wrapper と backdrop が DOM に残り続けるため、
 * その間のタップが背後のカードやボタンに届かず「閉じた直後に開けない」状態になる。
 * 閉じ始めた時点でクリックを透過させることで、アニメーションを保ったまま
 * 即座に開き直せるようにする。
 *
 * HeroUI の Modal の classNames に展開して使う。
 *
 *   classNames={{ base: "...", ...closingPassthroughClassNames(isOpen) }}
 */
export function closingPassthroughClassNames(isOpen: boolean) {
  return {
    wrapper: isOpen ? "" : "pointer-events-none",
    backdrop: isOpen ? "" : "pointer-events-none",
  };
}

/*
 * 背の低い横長の画面(横向きのスマホ。幅 640px 以上・高さ 604px 以下)では、中央のモーダルを丸ごと送れる形にする。
 *
 * 本文の中で送る形(scrollBehavior="inside")は、見出しとフッターが動かない。見出しとフッターだけで
 * 約 280px あるモーダル(デッキ情報)は、高さ 375px の画面では本文の分が残らず、画像もデッキコードも
 * カードリストも見えなくなる(2027-01-02 の webapp #293 で inside にしたときに起きた)。
 * この広さの画面でだけ上限を外し、外枠(wrapper)を先頭から送る形にする。先頭から始まるので閉じるボタンにも届く。
 *
 *   - wrapper: 縦に送る。中央寄せ(items-center)のまま画面より高くなると、上端が画面の外に出て届かないので、
 *     先頭寄せにして、中央へ寄せるのは base の上下の余白(auto)に任せる。余白の auto は、収まるときは
 *     中央に寄せ、収まらないときは 0 になる(先頭から始まる)。上下の 8px の隙間は wrapper の余白で取る
 *   - base: 上限を外す。上下の余白(sm 以上は 64px)は auto に置き換える
 *   - body: 自分では送らない。溢れない overflow-y-auto の箱を残すと、iOS ではその上から始めたスワイプで
 *     外枠が動かない(react-aria の usePreventScroll が止める)
 *
 * 縦向きのスマホ(幅 640px 未満)は上下の余白が 8px ずつで、本文の分が残るので変えない。
 *
 * Modal の classNames に足して使う(scrollBehavior="inside" の中央モーダル向け)。
 */
export const SHORT_WIDE_MODAL_CLASS_NAMES = {
  wrapper: "sm:short:items-start sm:short:overflow-y-auto sm:short:py-2",
  base: "sm:short:my-auto sm:short:max-h-none",
  body: "sm:short:overflow-y-visible",
} as const;

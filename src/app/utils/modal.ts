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
 * 背の低い画面(横向きのスマホなど。globals.css の low-screen)では、中央のモーダルを丸ごと送れる形にする。
 *
 * 本文の中で送る形(scrollBehavior="inside")は、見出しとフッターが動かない。見出しとフッターだけで
 * 約 274px あるモーダル(デッキ情報)は、高さ 375px の画面では本文の分が残らず、画像もデッキコードも
 * カードリストも見えなくなる(2027-01-02 の webapp #293 で inside にしたときに起きた)。
 * この高さの画面でだけ上限を外し、外枠(wrapper)を先頭から送る形にする。先頭から始まるので閉じるボタンにも届く。
 * 最初は幅 640px 以上に限っていたが(#294)、横向きでも幅が 568px の小さな端末が漏れていたので、幅を問わない
 * 高さの条件を足した(区切りの根拠は globals.css)。
 *
 *   - wrapper: 縦に送る。中央寄せ(items-center)のまま画面より高くなると、上端が画面の外に出て届かないので、
 *     先頭寄せにして、中央へ寄せるのは base の上下の余白(auto)に任せる。余白の auto は、収まるときは
 *     中央に寄せ、収まらないときは 0 になる(先頭から始まる)。上下の 8px の隙間は wrapper の余白で取る
 *   - base: 上限を外す。上下の余白(幅 640px 未満は 4px、以上は 64px)は auto に置き換える
 *   - body: 自分では送らない。溢れない overflow-y-auto の箱を残すと、iOS ではその上から始めたスワイプで
 *     外枠が動かない(react-aria の usePreventScroll が止める)
 *
 * Modal の classNames に足して使う(scrollBehavior="inside" の中央モーダル向け)。
 */
export const LOW_SCREEN_MODAL_CLASS_NAMES = {
  wrapper: "low-screen:items-start low-screen:overflow-y-auto low-screen:py-2",
  base: "low-screen:my-auto low-screen:max-h-none",
  body: "low-screen:overflow-y-visible",
} as const;

"use client";

import { cn, Modal as HeroUIModal, type ModalProps } from "@heroui/react";
import { useReducedMotion, type Variants } from "framer-motion";

import { useClientValue } from "@app/hooks/useClientValue";
import { useDeferredOverlayOpen } from "@app/hooks/useDeferredOpen";
import { FINE_POINTER_QUERY, resolveSheetHideCloseButton } from "@app/utils/sheetCloseButton";

/*
 * モーダルの出入りのアニメーションを差し替えた Modal。
 * アプリ内のモーダルはすべて @heroui/react ではなくこれを使う。
 *
 * HeroUI 既定の動きには次の問題があった。
 *
 *   1. 中央モーダルなのにモバイルでは拡縮が起きない(--scale-enter/--scale-exit が
 *      どちらも 100%)。出るときは実質フェードだけで、開いた手応えが無い。
 *   2. 入場と退場が非対称。入るときは動かないのに、閉じるときだけ 80px 下に落ちる。
 *      中央に出たものが下に流れて消えるので、どこへ片付いたのか分からない。
 *   3. 遅い。入場は 0.4s(y は spring 0.6s)、退場も 0.3s あり、開閉のたびに待たされる。
 *
 * 置き換えの方針は「入場は距離を持たせて静かに止め、退場は入場より一段速く」。
 *
 *   - 中央(center/top 系): 少し奥・少し下から迫り上がる scale + fade。最後に軽く
 *     行き過ぎて落ち着く spring にして、ダイアログが「乗ってくる」感触を出す。
 *   - 下寄せ(bottom): 画面外から滑り込むシート。iOS/Android のボトムシートに合わせ、
 *     弾ませず減速だけで着地させる。退場は同じ経路をそのまま下に戻す。
 *
 * 退場を極端に速くはしない。backdrop のフェードは HeroUI 内部で enter 0.4s /
 * exit 0.3s に固定されていて動かせないため、これより大きく先行させると
 * 「本体が消えたのに背景の暗幕だけ残る」ように見える。
 */

// HeroUI の TRANSITION_EASINGS と同じ値。単体で import できないため定数で持つ
const EASE_OUT = [0, 0, 0.2, 1] as const;
const EASE_IN = [0.4, 0, 1, 1] as const;
// 序盤で一気に動いて終盤で滑り込む。iOS のシート表示に近い減速カーブ
const EASE_SHEET_OUT = [0.32, 0.72, 0, 1] as const;

// 中央に出るダイアログ(placement: center / top / auto など)
const dialogMotion: Variants = {
  enter: {
    scale: 1,
    y: 0,
    opacity: 1,
    transition: {
      // visualDuration は「見た目で止まったと感じるまで」の時間。
      // bounce と独立して指定できるので、弾みを足しても体感速度が変わらない
      scale: { type: "spring", visualDuration: 0.3, bounce: 0.18 },
      y: { type: "spring", visualDuration: 0.3, bounce: 0.18 },
      // 透明度まで弾ませると点滅して見えるので、こちらは時間指定で先に決着させる
      opacity: { duration: 0.15, ease: EASE_OUT },
    },
  },
  exit: {
    scale: 0.95,
    y: 12,
    opacity: 0,
    transition: { duration: 0.18, ease: EASE_IN },
  },
};

// 画面下端に貼り付くシート(placement: bottom)
const sheetMotion: Variants = {
  enter: {
    y: 0,
    opacity: 1,
    transition: {
      /*
       * wrapper は画面全体なので y:100% = 画面の高さぶん動く。
       * ここで spring を使うと、長い距離を指数的に収束する裾が残って
       * 「止まったように見えてから 200ms ほど数 px 動き続ける」状態になる
       * (実測で 585ms 時点でも 3.7px 残っていた)。時間指定にして停止を確定させる
       */
      y: { duration: 0.36, ease: EASE_SHEET_OUT },
      // 画面外から入ってくる途中で色が乗るように、フェードは短く済ませる
      opacity: { duration: 0.15, ease: EASE_OUT },
    },
  },
  exit: {
    y: "100%",
    opacity: 0,
    transition: {
      y: { duration: 0.24, ease: EASE_IN },
      opacity: { duration: 0.18, ease: EASE_IN },
    },
  },
};

// OS で視差効果を減らす設定をしている場合。位置や拡縮を動かさずフェードだけにする
const reducedMotion: Variants = {
  enter: { opacity: 1, transition: { duration: 0.12, ease: EASE_OUT } },
  exit: { opacity: 0, transition: { duration: 0.1, ease: EASE_IN } },
};

/*
 * 下寄せシート(placement: bottom)を画面下端に貼り付けるための打ち消し。
 *
 * HeroUI の base スロットは `my-1 sm:my-16` を持つ。呼び出し側はモバイル向けに
 * `my-0` を指定しているが、`sm:my-16` は別ブレークポイントなので tailwind-merge では
 * 消えず、sm(640px)以上——タブレットやデスクトップ——でだけ上下に 64px の余白が残る。
 * シートは下端に貼り付く前提(rounded-b-none)なので、下に隙間が空くと浮いて見える。
 *
 * classNames.base は className より前に連結される(cn(classNames.base, className))ため、
 * 個別に上下マージンを持たせたいモーダルは className 側で上書きできる。
 */
const BOTTOM_SHEET_BASE = "sm:my-0";

/*
 * モーダル本体を、中身に押し広げさせない。
 *
 * HeroUI のモーダル本体(base)は、横並び(flex)の wrapper の中に w-full と左右の余白(mx-1。sm 以上は mx-6)で
 * 置かれる。flex の子は既定(min-width:auto)で中身の最小幅より狭くならないので、中身に縮められない幅
 * (… で省く長い名前、横スクロールの列、空白の無い長い英数字など)があると、本体が余白を食い潰して画面いっぱいに
 * 広がる(PC では max-w も越える)。省略や横スクロールは見た目には効いていても、要素の「中身の最小幅」は
 * 全文・全体の幅のまま外へ伝わるため。
 * 2026-12-13 に、記録の絞り込みシートの使用デッキ・デッキ情報の更新のタグの列・Myジムの編集の店舗の住所で
 * 実際に起きていた(Android の実機の録画と、幅 384px での実測)。
 *
 * min-w-0 で本体の幅を本来の幅(画面幅 - 余白、max-w まで)に固定する。中身はその中で省かれるか、横スクロールになる。
 * 呼び出し側が min-w-* を指定すれば、後勝ち(tailwind-merge)でそちらが効く。
 */
const MODAL_BASE = "min-w-0";

/*
 * 本文(body)は縦にだけ送る。
 *
 * iOS では、縦にスクロールする本文の上で指を斜め・横に動かすと、本文ごと左右にずれて跳ね返る
 * (横にはみ出す中身が無くても起きる。2026-12-13 にデッキの記録一覧モーダルの録画で確認)。
 * モーダルを開いている間、react-aria の usePreventScroll が iOS でだけ全要素に overscroll-behavior: contain を
 * 付け、WebKit は contain の向きを「親へスクロールを渡さない」に変える。overflow-y-auto だけの箱は
 * overflow-x も auto に計算されるので、横の動きを自分で受け取って跳ね返る、という見立て。
 *
 *   - overscroll-x-none: 本文の横の跳ね返りを切る(WebKit は none の向きだけ bounces を切る)
 *   - touch-pan-y: 本文の上では、横の指の動きをスクロールに使わない
 *   - touch-pinch-zoom: 2本指の拡大は残す(touch-pan-y だけだと拡大もできなくなる)
 *
 * touch-action は途中のスクロールの箱で初期値に戻る。そのため、
 *   - 本文の中の横スクロールの列(utils/hScrollRow.ts の H_SCROLL_ROW、タブの列)は、自分の箱で初期値に
 *     戻るので、これまでどおり横に送れる
 *   - 本文の中の「縦にだけスクロールする箱」の上では、本文の touch-pan-y が効かない。HeroUI の CardBody は
 *     既定で overflow-y-auto なので、カードを並べた本文ではカードの上が丸ごと抜ける。本文の中の
 *     .overflow-y-auto の要素にも同じ指定を掛ける(横にも送る箱は除く)
 *
 * 最初はデッキの記録一覧モーダルだけに入れた(webapp #155)。同じ作りの本文は 2026-12-13 の精査で 31 個
 * あったので、すべてのモーダルが通るここへ移した。呼び出し側が classNames.body で touch-* や
 * overscroll-x-* を指定すれば、後勝ち(tailwind-merge)でそちらが効く。
 */
const MODAL_BODY = [
  "overscroll-x-none touch-pan-y touch-pinch-zoom",
  "[&_.overflow-y-auto:not(.overflow-x-auto,.overflow-x-scroll)]:touch-pan-y",
  "[&_.overflow-y-auto:not(.overflow-x-auto,.overflow-x-scroll)]:touch-pinch-zoom",
].join(" ");

/*
 * 中央ダイアログ(placement="center")の wrapper の高さ。
 *
 * HeroUI は wrapper の高さを h-(--visual-viewport-height)、つまり react-aria の useViewportSize が
 * 返す visualViewport.height の実測値にしていて(テーマの h-[100dvh] は後勝ちで上書きされる)、
 * visualViewport の resize のたびに更新する。中央寄せ(items-center)なので、この高さが変わるたびに
 * ダイアログの位置が動く。
 *
 * モバイルではブラウザのツールバー(iOS Safari の下部バー、Android Chrome の URL バー)の出し入れでも
 * visualViewport.height が変わる。とくにログインのポップアップ(別タブ)から戻ったときはツールバーが
 * 展開された状態で復帰するので、開いた時点でツールバーが畳まれていると、復帰の瞬間にダイアログが
 * 数十 px 跳ね、暗幕ごと描き直されてちらつく(キャンセル検知の有無に関わらず起きる)。
 *
 * 一方この追従には、キーボード表示時に中央ダイアログを可視領域へ収める役目がある(キーボードが
 * 出ると visualViewport.height が大きく縮む)。そこで min(100svh, visualViewport の高さ) にする。
 * svh はツールバーを出した状態の高さなので、ツールバーの出し入れ(常に svh 以上の範囲で変わる)には
 * 追従せず、キーボードで svh を下回ったときだけ追従する。ツールバーが畳まれている間はその分(半分)
 * だけ上寄りになるが、暗幕(backdrop)は別要素で inset-0 のまま全面を覆うので隙間は出ない。
 * 下寄せシート(bottom。未指定の auto もモバイルでは下端)は下端に貼り付く前提なので触らない。
 *
 * svh を知らないブラウザ(iOS 15.3 以前、Chrome 107 以前)では min() ごと無効になるので、
 * @supports で囲んで HeroUI の既定(実測値に追従)をそのまま残す。変種付きなので tailwind-merge は
 * 既定の h-(--visual-viewport-height) を消さず、対応ブラウザでは後に出るこちらが勝つ。
 */
const CENTER_DIALOG_WRAPPER =
  "supports-[height:100svh]:h-[min(100svh,var(--visual-viewport-height,100dvh))]";

/*
 * 閉じるボタン(×)の大きさ。アイコンは 1em なので文字サイズで決まり、p-2 込みで
 * text-xl なら 36px 四方になる。以前はモーダルごとに既定(16px→32px)・text-xl(36px)・
 * text-2xl(40px)とばらばらだったので、ここで一律に揃える。
 * 位置や色だけ変えたいモーダルは classNames.closeButton で上書きでき、大きさも
 * 後勝ち(tailwind-merge)で変えられるが、揃えるために原則として指定しない
 */
const CLOSE_BUTTON_SIZE = "text-xl";

// マウス主体の端末か(pointer: fine)。タブレットにマウスを繋ぐ等で変わるので変化を購読する。
// MediaQueryList はモジュールで1つを共有する。getSnapshot は描画のたびに(閉じているモーダルでも)
// 呼ばれるので、毎回 matchMedia でクエリを作り直さず、プロパティを読むだけにする。
// matchMedia が無い環境(jsdom 等)では null にし、「タッチ主体」扱いで呼び出し側の指定をそのまま使う
let finePointerMql: MediaQueryList | null | undefined;

function getFinePointerMql(): MediaQueryList | null {
  if (finePointerMql === undefined) {
    finePointerMql =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia(FINE_POINTER_QUERY)
        : null;
  }
  return finePointerMql;
}

function subscribeFinePointer(onChange: () => void): () => void {
  const mql = getFinePointerMql();
  if (!mql) return () => {};
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function isFinePointerNow(): boolean {
  return getFinePointerMql()?.matches ?? false;
}

function useIsFinePointer(): boolean {
  // サーバ描画とハイドレーション時は「タッチ主体」とみなし、呼び出し側の hideCloseButton をそのまま使う。
  // モーダルは開かれてから描画されるので、その時点では実測値になっている
  return useClientValue(isFinePointerNow, false, subscribeFinePointer);
}

function getMotionVariants(placement: ModalProps["placement"], shouldReduceMotion: boolean) {
  if (shouldReduceMotion) return reducedMotion;

  // bottom は常に下端(モバイル/デスクトップとも items-end)なのでシート扱い。
  // auto と bottom-center はモバイルでだけ下端になるが、デスクトップでは中央に出る。
  // 画面高ぶんのスライドは中央表示では大げさなので、こちらはダイアログ側に寄せておく
  return placement === "bottom" ? sheetMotion : dialogMotion;
}

export function Modal({
  motionProps,
  placement,
  classNames,
  hideCloseButton,
  isOpen,
  defaultOpen,
  onOpenChange,
  ...props
}: ModalProps) {
  // 開く描画を、開くタップの応答から切り離す(hooks/useDeferredOpen)
  const [deferredOpen, noteOpenChange] = useDeferredOverlayOpen(isOpen, defaultOpen);
  // 端末の設定を尊重する。SSR 時は null(= 視差効果あり)になる
  const shouldReduceMotion = useReducedMotion() ?? false;
  const isFinePointer = useIsFinePointer();

  /*
   * 下寄せシートはヘッダーのスワイプで閉じる前提で × を隠しているものが多いが、
   * マウスではその操作が自然でなく、外側クリックでも閉じないシートは閉じる手段が
   * Esc しか無くなる。マウス主体の端末では × を出す(判定は utils/sheetCloseButton.ts)。
   */
  const resolvedHideCloseButton = resolveSheetHideCloseButton({
    placement,
    hideCloseButton,
    isKeyboardDismissDisabled: props.isKeyboardDismissDisabled,
    isFinePointer,
  });
  const isSheet = placement === "bottom";
  const isCenteredDialog = placement === "center";
  // × はシート右上(top-1 right-1、36px 四方)に絶対配置される。pe-14(56px)で 16px 以上空く。ヘッダーの右端に
  // 操作(記録情報の共有/メニュー、対戦結果編集の削除、絞り込みの解除など)を置くシートで
  // 重ならないよう、× を出す条件と同じ pointer-fine: でヘッダーの右余白をここで確保する。
  // 各シートに余白を書かせると、右端に操作を足したときに漏れる(実際に1件漏れた)。
  // 変種付きなので、シート側の px-* とは tailwind-merge で競合せず両方残る
  const sheetHeaderClass = isSheet && !resolvedHideCloseButton ? "pointer-fine:pe-14" : undefined;

  return (
    <HeroUIModal
      {...props}
      isOpen={deferredOpen}
      onOpenChange={(open) => {
        noteOpenChange(open);
        onOpenChange?.(open);
      }}
      placement={placement}
      hideCloseButton={resolvedHideCloseButton}
      classNames={{
        ...classNames,
        closeButton: cn(CLOSE_BUTTON_SIZE, classNames?.closeButton),
        base: cn(MODAL_BASE, isSheet && BOTTOM_SHEET_BASE, classNames?.base),
        body: cn(MODAL_BODY, classNames?.body),
        ...(isSheet && {
          header: cn(sheetHeaderClass, classNames?.header),
        }),
        ...(isCenteredDialog && {
          wrapper: cn(CENTER_DIALOG_WRAPPER, classNames?.wrapper),
        }),
      }}
      // 呼び出し側が明示した motionProps があればそちらを優先する
      motionProps={motionProps ?? { variants: getMotionVariants(placement, shouldReduceMotion) }}
    />
  );
}

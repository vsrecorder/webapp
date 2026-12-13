import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { noteReturnNavigation } from "@app/utils/returnNavigation";
import { isModalHistoryPop, readModalHistoryDepth } from "@app/utils/modalHistory";

/*
 * ページを表示したとき、必ずページ先頭から表示する。
 * 対象は「戻る/進む(履歴移動)」と「リンクによるページ遷移」の両方。
 *
 * リロードも同じく先頭から表示する。scrollRestoration を manual にしてあるので
 * ブラウザ自身の位置復元は働かず、読み込んだ時点で先頭にいる。
 * (2026-10 に一度「直前の位置にとどまる」を入れたが、先頭に戻す方針へ戻した)
 *
 * --- 履歴移動(戻る/進む) ---
 *
 * 直す対象の不具合:
 *   ホームなどへ戻ったときに、離脱時とも先頭とも違う「ページの途中」が表示される。
 *
 * 原因:
 *   ブラウザは戻る操作のとき、そのページを離れたときのスクロール位置を復元しようとする。
 *   ところがこのアプリのページは、バッジ・戦績・カレンダー・一覧などを
 *   クライアント側で取得してから高さが確定するため、戻った直後の文書は
 *   離脱時よりずっと短い。その状態で復元されると位置がスクロール上限まで
 *   切り詰められ、さらにその後データが届いて高さが伸びると、ブラウザの
 *   スクロールアンカリングが働いて、切り詰められた位置を起点に別の場所へずれる。
 *
 *   実測(ホーム相当のページ, 離脱時 y=1800 / 高さ4952):
 *     戻った直後  y=1420  h=2264 (各パネルが取得前で縮んでいる → 上限で切り詰め)
 *     600ms後     y=3212  h=4952 (伸びた分をアンカリングが追いかけてずれる)
 *
 * 対応:
 *   ブラウザ任せの復元では「コンテンツが揃うまで待つ」制御ができないため、
 *   scrollRestoration を manual にして復元自体を止め、履歴移動では先頭を表示する。
 *   manual にするだけでは直前のページのスクロール位置がそのまま残るので、
 *   popstate で明示的に先頭へ戻す。
 *
 * --- リンク遷移 ---
 *
 * 直す対象の不具合:
 *   ホームだけ、別のページのスクロール位置を引きずったまま表示される。
 *
 * 原因:
 *   App Router は遷移のたびにページ先頭へスクロールし直すが、その判定は
 *   「新しいページの先頭要素の上端がビューポート内にあるなら、もう先頭が見えている
 *   ので何もしない」というもの。ホーム(ダッシュボード)は表示までにサーバ側で複数の
 *   取得を挟むため、遷移の瞬間に loading.tsx のフォールバック(高さ1画面ぶん)だけの
 *   状態を必ず経由する。このとき文書が1画面まで縮み、前のページのスクロール位置が
 *   スクロール上限へ切り詰められる。切り詰められた結果、先頭要素の上端がビューポート内へ
 *   入ってしまい、App Router は「もう先頭が見えている」と誤って判断してスクロールしない。
 *
 *   実測(/terms で y=1500 → ホームへ遷移, ビューポート高 844):
 *      63ms  y=  28  h= 872 (フォールバックのみ。1500が上限28へ切り詰め → 先頭要素top=28)
 *     438ms  y=1500  h=5845 (本体が届いて伸び、ブラウザが切り詰め前の1500を復元)
 *
 *   スクロールの処理は1遷移につき1回きりなので、後から文書が伸びても処理し直されない。
 *   フォールバックが実ページ相当の高さを持つ他ページ(記録一覧・デッキ一覧など)では
 *   切り詰めが起きないため、この不具合はホームだけに現れる。
 *
 * 対応:
 *   フォールバックの高さに結果が左右されないよう、pathname が変わったら自前で先頭へ戻す。
 *
 * 例外:
 *   ページ内リンク(#付き)のURLへ移動した場合は、先頭ではなくその位置へ移動する。
 *   ただし履歴移動で別ページから戻ってきた直後は移動先がまだ描画されていないため、
 *   見つからない場合は先頭に倒す(前ページの位置を持ち込まないことを優先する)。
 *
 * 例外(閉じたモーダルの戻り先へ「進む」):
 *   モーダルを画面の操作で閉じると、開くときに積んだ戻り先が「進む」側に残る(消す手段が無い)。
 *   同じページに居るまま「進む」でそこへ入るのはページの移動ではないので、先頭へは戻さない。
 *   戻すと、モーダルを閉じたあとに「進む」を押しただけでページが先頭へ飛ぶ。絞り込みのシートでは、
 *   残った戻り先の URL が適用前の条件なので一覧の条件も前のものに変わるが(useRecordListFilterInUrl)、
 *   デッキの詳細ページのように一覧がページの下のほうにあると、先頭へ飛んで一覧が見えなくなっていた。
 *   そこから「戻る」で元の履歴へ戻るのも同じページの中の動きなので、先頭へは戻さない。
 *   別のページから戻ってきて着地した場合(pathname が変わる)は、これまでどおり先頭へ戻す。
 *
 * 既存の位置復元との関係:
 *   一覧からモーダル/詳細へ入って戻る導線には、対象カードまで移動する個別の復元処理が
 *   各ページにある(記録一覧の scrollToCard、大会結果の scrollToId など)。
 *   いずれも対象の描画を待ってから走るため、この先頭リセットより後になり、上書きされない。
 */
export function useScrollResetOnNavigation() {
  const pathname = usePathname();

  // 履歴移動の前に居たページ。popstate の時点では location は移動後、こちらは移動前のまま
  // (描画が済むと下の effect が移動後に合わせる。同じページの中の履歴移動では変わらない)
  const currentPathRef = useRef(pathname);
  // 同じページのまま、閉じたモーダルの戻り先に居るか(そこから同じページの中で動くのも、ページの移動ではない)
  const onLeftoverModalEntryRef = useRef(false);
  useEffect(() => {
    currentPathRef.current = pathname;
    onLeftoverModalEntryRef.current = false;
  }, [pathname]);

  useEffect(() => {
    if (!("scrollRestoration" in window.history)) return;

    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";

    // 不正なエスケープを含むハッシュは decodeURIComponent が投げるため、その場合は素のまま扱う
    const decodeHash = (raw: string): string => {
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    };

    const handlePopState = (event: PopStateEvent) => {
      // モーダルを閉じるためのバックと、閉じたあとに戻り先を取り除く巻き戻し
      // (useCloseModalOnBack)はページ遷移ではない。ここで先頭へ戻すと、
      // モーダルを閉じただけで背面が勝手に先頭へ飛んでしまう
      if (isModalHistoryPop(event)) return;

      // 同じページのまま、閉じたモーダルの戻り先(進む側に残ったもの)へ入った・そこから出た。
      // どちらもページの移動ではない
      if (window.location.pathname === currentPathRef.current) {
        const wasOnLeftover = onLeftoverModalEntryRef.current;
        onLeftoverModalEntryRef.current = readModalHistoryDepth(event.state) > 0;
        if (onLeftoverModalEntryRef.current || wasOnLeftover) return;
      } else {
        onLeftoverModalEntryRef.current = false;
      }

      // 戻ってきたときだけ前の状態を戻す一覧のために、戻ってきたことを控える
      noteReturnNavigation();

      const hash = window.location.hash;

      if (hash.length > 1) {
        const target = document.getElementById(decodeHash(hash.slice(1)));
        if (target) {
          target.scrollIntoView();
          return;
        }
      }

      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.history.scrollRestoration = previous;
    };
  }, []);

  /*
   * ページ内の戻るリンク(BackLink)で戻ったことも控える。ホーム画面に追加したアプリには
   * ブラウザの戻るボタンが無いので、戻るリンクがそれの代わりになる(utils/returnNavigation)。
   * BackLink はサーバコンポーネントからも使うので、部品にはしるし(data-back-link)だけを付け、
   * 押下はここでまとめて拾う。新しいタブで開く押し方は、このタブの移動ではないので除く。
   */
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const link = (event.target as Element | null)?.closest?.("a[data-back-link][href]");
      if (!(link instanceof HTMLAnchorElement)) return;

      noteReturnNavigation(new URL(link.href).pathname);
    };

    document.addEventListener("click", handleClick, true);

    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  // リンク遷移。ページが変わった最初の描画で先頭へ戻す。
  // ハッシュ付きのURLへ移動したときは、その移動先(App Router が処理する)を優先して何もしない。
  useEffect(() => {
    if (window.location.hash.length > 1) return;

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
}

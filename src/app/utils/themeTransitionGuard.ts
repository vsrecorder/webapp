/*
 * テーマ(ライト/ダーク)が切り替わる瞬間だけ、全要素のトランジションを止める。
 *
 * 要素ごとにトランジションの長さが違うと、切り替えの途中で色がばらばらに変わって見える。
 * 以前は next-themes の disableTransitionOnChange に任せていたが、あちらは「テーマを当てるたび」に
 * 止める用の <style>(全要素に掛かる)を差し込んで外す作りで、テーマが変わっていないページの
 * 表示のたびにも動いていた(マウント時に 2 回)。全要素に掛かる規則の出し入れは、ページ全体の
 * スタイルを計算し直させる。ホーム(約 1,400 要素)では、ハイドレーション直後に 100ms 前後
 * (CPU 4 倍絞り)の塞がりになり、読み込み直後のタップを遅らせていた(2027-01-02 の実測)。
 *
 * ここでは <html> の class を見張り、ライト/ダークが実際に変わったときだけ止める。
 * next-themes がマウント時に同じ class を付け直すだけのときは、何もしない。
 * 切り替えの経路(メニューからの切り替え・OS の設定の変更・別タブでの切り替え)を問わず効く。
 */

const GUARD_CSS = "*,*::before,*::after{transition:none!important}";

function currentScheme(root: HTMLElement): "dark" | "light" {
  return root.classList.contains("dark") ? "dark" : "light";
}

// 見張りを始める。戻り値は後始末
export function watchThemeChange(doc: Document = document): () => void {
  const root = doc.documentElement;
  const view = doc.defaultView;
  let scheme = currentScheme(root);
  let style: HTMLStyleElement | null = null;
  let frame = 0;

  const release = () => {
    style?.remove();
    style = null;
  };

  const observer = new MutationObserver(() => {
    const next = currentScheme(root);
    if (next === scheme) return;
    scheme = next;

    // class が変わった直後(スタイルが計算し直される前)に呼ばれるので、ここで差し込めば間に合う
    if (!style) {
      style = doc.createElement("style");
      style.appendChild(doc.createTextNode(GUARD_CSS));
      doc.head.appendChild(style);
    }

    // 新しい色で 1 回描かれたあとに外す。描かれる前に外すと、外した瞬間にトランジションが始まる
    if (!view) return;
    view.cancelAnimationFrame(frame);
    frame = view.requestAnimationFrame(() => {
      frame = view.requestAnimationFrame(release);
    });
  });

  observer.observe(root, { attributes: true, attributeFilter: ["class"] });

  return () => {
    observer.disconnect();
    view?.cancelAnimationFrame(frame);
    release();
  };
}

/*
 * react-aria(usePress)が実行時に <head> へ差し込む <style> の id。
 *
 * この id の要素が文書にあると、react-aria は差し込みをやめる。ルートレイアウトが空の <style> を
 * この id で出し、規則そのものは globals.css が持つ(理由は globals.css の先頭)。
 *
 * react-aria の版が上がって id や規則が変わると、こちらの写しが古くなる。
 * reactAriaPressableStyle.test.ts が、入っている react-aria の中身と突き合わせて知らせる。
 */
export const REACT_ARIA_PRESSABLE_STYLE_ID = "react-aria-pressable-style";

// react-aria が押せる部品に付ける属性(globals.css の規則のセレクタ)
export const REACT_ARIA_PRESSABLE_ATTRIBUTE = "data-react-aria-pressable";

// react-aria が差し込む規則の宣言(globals.css に同じものを書いている)
export const REACT_ARIA_PRESSABLE_DECLARATION = "touch-action: pan-x pan-y pinch-zoom;";

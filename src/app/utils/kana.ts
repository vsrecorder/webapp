// カタカナをひらがなに変換する。
// ポケモン名（カタカナ）をひらがな入力でも検索できるようにするために使う。
export function katakanaToHiragana(str: string): string {
  return str.replace(/[ァ-ヶ]/g, (match) => {
    const charCode = match.charCodeAt(0);

    // 「ヴ」はひらがなの「ゔ」へ、それ以外は一律 -0x60
    return String.fromCharCode(charCode === 0x30f4 ? 0x3094 : charCode - 0x60);
  });
}

/*
 * 全角の英数字・記号を半角に、半角カタカナを全角にそろえる(「ＣＬ」→「CL」、「ｶﾞﾌﾞ」→「ガブ」)。
 * ほかの文字には触れない。
 *
 * 文字列まるごとの NFKC は使わない。「①」→「1」、「㈱」→「(株)」のように、幅のほかの違いまで
 * 寄せてしまい、同じ名前かどうかの判定(タグの重複)に使うと、別の名前を同名扱いにするため。
 * 半角カタカナの並びだけは NFKC に通す(濁点・半濁点が別の文字で、前の文字と合成する必要がある)
 */
export function foldWidth(str: string): string {
  return str
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[｡-ﾟ]+/g, (run) => run.normalize("NFKC"));
}

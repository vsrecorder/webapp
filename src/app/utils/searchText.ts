/*
 * 画面の中の検索(選択肢・候補の絞り込み)で使う、文字の比べ方。
 *
 * デッキや相手のデッキは、名前のほかにポケモンのアイコン(スプライト)を持つ。名前は人によって略す
 * (「ドラパ」「リザ」)ので、名前だけを探すと、アイコンがドラパルトでも「ドラパルト」と打つと消える。
 * アイコンのポケモン名も探す対象に入れる。
 */

/*
 * 検索用に表記を正規化する。全角・半角(NFKC)、大文字・小文字、カタカナ・ひらがなの違いを無視する。
 * 表記ゆれを探すための検索なので、「どらぱ」でも「ドラパ」「ﾄﾞﾗﾊﾟ」が引けるようにしている
 */
export function normalizeForSearch(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, "");
}

// 検索語が、渡した文字列のどれかに含まれるか。空の検索語は何にでも当たる
export function matchesSearch(query: string, texts: readonly (string | null | undefined)[]): boolean {
  const q = normalizeForSearch(query);
  if (!q) return true;

  return texts.some((text) => !!text && normalizeForSearch(text).includes(q));
}

// スプライトの ID → ポケモン名(usePokemonSpriteNames が作る)。まだ届いていないあいだは空
export type SpriteNames = ReadonlyMap<string, string>;

// ID は4桁ゼロ埋め("0006")で届くが、ゼロ埋めの無い形でも同じものとして引けるようにそろえる
export function spriteNameKey(id: string): string {
  return id.replace(/^0+(?!$)/, "");
}

// スプライト(id を持つもの)の並びから、ポケモン名を引く。名前の分からないものは飛ばす
export function spriteNamesOf(
  sprites: readonly ({ id: string } | null | undefined)[] | null | undefined,
  names: SpriteNames,
): string[] {
  const ret: string[] = [];
  for (const sprite of sprites ?? []) {
    const name = sprite ? names.get(spriteNameKey(sprite.id)) : undefined;
    if (name) ret.push(name);
  }
  return ret;
}

/*
 * 名前とアイコンを持つもの(デッキ・相手のデッキ)が、検索語に当たるか。
 * 名前か、アイコンのポケモン名のどれかに含まれれば当たる。
 * ポケモン名がまだ届いていない(names が空)あいだは、名前だけで探す。
 */
export function matchesNameOrSprites(
  query: string,
  name: string,
  sprites: readonly ({ id: string } | null | undefined)[] | null | undefined,
  names: SpriteNames,
): boolean {
  return matchesSearch(query, [name, ...spriteNamesOf(sprites, names)]);
}

// 大会カードに出す店舗名。「ポケモンカードステーション・」は多くの店に付いて長くなるだけなので落とす
export function cityleagueShopLabel(shopName: string): string {
  return shopName.replace(/ポケモンカードステーション・/g, "");
}

"use client";

import { type RefObject, forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, type AvatarProps } from "@heroui/avatar";

/*
 * 利用者のアイコン。HeroUI の Avatar を、ページを開いた最初の描画から画像が見える形で出す。
 *
 * HeroUI の Avatar は、画像を読み込めたことを JavaScript で確かめるまで画像を透明
 * (opacity-0。読み込めたら data-loaded を付けて opacity-100)にしておく。サーバの HTML では
 * 画像が届いていても透明で、ハイドレーションが終わるまで灰色の丸だけが見える。ページを
 * 読み直す(Android の引っ張って更新など)たびに、ヘッダーや名前のカードのアイコンが一瞬
 * 灰色に戻ってちらつく(2026-12-12、運営者の録画。手元の開発サーバでは 0.9 秒ほど)。
 *
 * そこで画像は最初から見える(opacity-100)ようにしておき、読み込みに失敗したと分かったとき
 * だけ元の透明に戻す(壊れた画像の印を出さず、これまでどおり灰色の丸にする)。失敗は2つの
 * 道で知る:
 *   - Avatar がマウント後に画像を読み直して知らせる onError
 *   - マウント後に、実際の画像要素が「読み終えたのに大きさが無い」かを見る
 *     (壊れた画像がキャッシュにあると、Avatar は onError を呼ばずに失敗として扱うため)
 *
 * onError は描画をまたいで同じ関数を渡す。Avatar(@heroui/use-image)は onError が変わるたびに
 * 画像の読み直しをやり直すので、描画ごとに作り直すと読み直しが繰り返される。
 *
 * 見える形にするクラスは classNames.img ではなく imgProps で渡す。Avatar は画像のクラスを
 * 計算し直す条件に classNames を入れておらず(imgProps は入っている)、classNames.img だけを
 * 変えても、失敗したあとに透明へ戻らない。imgProps のクラスは HeroUI のクラスの後ろに
 * 足されるだけなので、!(important)で opacity-0 に勝たせる。
 *
 * ほかの使い方は HeroUI の Avatar と同じ。DropdownTrigger の中にも置けるよう ref を通す。
 */
const UserAvatar = forwardRef<HTMLSpanElement, AvatarProps>(function UserAvatar(
  { onError, src, imgRef: imgRefProp, imgProps, ...props },
  ref,
) {
  // どの画像で失敗したか(画像が変われば、もう一度見える形で出す)
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = src !== undefined && failedSrc === src;

  // 呼び出し側の onError は ref で持ち、Avatar へは同じ関数を渡し続ける
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const handleError = useCallback(() => {
    setFailedSrc(src ?? null);
    onErrorRef.current?.();
  }, [src]);

  // 画像要素を受け取る ref。呼び出し側の imgRef にも渡す(描画ごとに作り直さない)
  const ownImgRef = useRef<HTMLImageElement | null>(null);
  const setImgRef = useCallback(
    (node: HTMLImageElement | null) => {
      ownImgRef.current = node;
      if (typeof imgRefProp === "function") imgRefProp(node);
      else if (imgRefProp) (imgRefProp as RefObject<HTMLImageElement | null>).current = node;
    },
    [imgRefProp],
  );

  useEffect(() => {
    const img = ownImgRef.current;
    if (src && img && img.complete && img.naturalWidth === 0) setFailedSrc(src);
  }, [src]);

  // 失敗するまでは、画像を最初から見せる。失敗したら呼び出し側の imgProps だけに戻す
  // (オブジェクトは failed が変わったときだけ作り直す。Avatar はこれが変わると画像を描き直す)
  const visibleImgProps = useMemo(
    () =>
      failed
        ? imgProps
        : { ...imgProps, className: `${imgProps?.className ?? ""} !opacity-100`.trim() },
    [failed, imgProps],
  );

  return (
    <Avatar
      ref={ref}
      src={src}
      {...props}
      imgRef={setImgRef}
      onError={handleError}
      imgProps={visibleImgProps}
    />
  );
});

export default UserAvatar;

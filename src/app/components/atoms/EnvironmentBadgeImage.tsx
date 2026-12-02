"use client";

import { useState, type ReactNode } from "react";
import { Image, type ImageProps } from "@heroui/react";

import { environmentBadgeImageUrl } from "@app/utils/badgeImage";

type Props = Omit<ImageProps, "src" | "alt"> & {
  environmentId: string;
  alt: string;
  // 画像を読み込めなかったときに代わりに出すもの。枠の寸法は呼び出し側で揃える
  fallback: ReactNode;
};

// 対戦環境バッジの画像。CDN に画像が無い環境(2026-12 に sv4a で実際にあった)でも
// 壊れた画像のマークを出さず、呼び出し側が渡した代わりの表示に切り替える。
export default function EnvironmentBadgeImage({
  environmentId,
  alt,
  fallback,
  onError,
  ...props
}: Props) {
  const src = environmentBadgeImageUrl(environmentId);
  // 失敗した URL を覚えておく。別の環境に切り替わると src が変わるので、
  // 失敗の状態を戻す処理を書かなくても新しい画像を読みに行く
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === src) {
    return <>{fallback}</>;
  }

  return (
    <Image
      {...props}
      alt={alt}
      src={src}
      onError={() => {
        setFailedSrc(src);
        onError?.();
      }}
    />
  );
}

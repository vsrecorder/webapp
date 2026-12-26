"use client";

import { ModalContent, ModalHeader, ModalBody } from "@heroui/react";
import {
  LuClipboardList,
  LuTrophy,
  LuLayers,
  LuMedal,
  LuFlame,
  LuAward,
  LuLock,
  LuUser,
} from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import { UserBadgeType } from "@app/types/badge";
import { formatJSTDate } from "@app/utils/date";

// BadgeGallery(バッジ) と OnboardingBadgePanel(はじめの一歩) で共通して使う
// バッジ表示部品。両パネルは DashboardSections 上で独立して表示/非表示・並び替えできる
// 必要があるため、それぞれ別コンポーネント・別フェッチとして分離しつつ、見た目を揃えている。

export function iconForKey(iconKey: string) {
  switch (iconKey) {
    case "user":
      return LuUser;
    case "record":
      return LuClipboardList;
    case "trophy":
      return LuTrophy;
    case "deck":
      return LuLayers;
    case "medal":
      return LuMedal;
    case "flame":
      return LuFlame;
    default:
      return LuAward;
  }
}

export function formatAchievedAt(dateStr: string): string {
  return `${formatJSTDate(dateStr)}に獲得`;
}

// マイルストーンバッジ(例:「駆け出しユーザー」「駆け出しビルダー」「駆け出しバトラー」)は
// タイル幅が狭く折り返しが不格好になるため、決まった区切り位置で明示的に改行して2行で見せる。
// 2行に収まるかはタイルの内側の幅で決まる(4文字 = 44px が要る)。BADGE_TILE_PADDING を参照。
const BADGE_NAME_SUFFIXES = ["ユーザー", "ビルダー", "バトラー"];

export function renderBadgeName(name: string) {
  const suffix = BADGE_NAME_SUFFIXES.find((s) => name.endsWith(s));
  if (suffix) {
    return (
      <>
        {name.slice(0, name.length - suffix.length)}
        <br />
        {suffix}
      </>
    );
  }

  return name;
}

/*
 * タイルの余白。左右は 4px に詰めてある。
 *
 * 左右も 12px(p-3)だった頃は、4列に並ぶと内側が 44px に届かず(幅 375px で 43px)、
 * 「駆け出し」「ユーザー」の各行がさらに割れて「駆け出／し／ユーザ／ー」の4行になっていた。
 * 4px なら幅 320px でも内側が 44px を超え、どの名前も2行に収まる。
 * 骨格(BadgeTileSkeleton)も同じ余白でないと、名前の行数がずれて高さが合わない。
 */
const BADGE_TILE_PADDING = "px-1 py-3";

export function BadgeTile({
  badge,
  onSelect,
  showCount = true,
}: {
  badge: UserBadgeType;
  onSelect: (badge: UserBadgeType) => void;
  showCount?: boolean;
}) {
  const Icon = badge.achieved ? iconForKey(badge.icon_key) : LuLock;
  const progress =
    badge.criteria_value > 0
      ? Math.min(100, Math.round((badge.current_value / badge.criteria_value) * 100))
      : 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(badge)}
      className={`flex w-full flex-col items-center gap-1.5 ${BADGE_TILE_PADDING} rounded-xl text-center transition-transform active:scale-95 ${
        badge.achieved ? "bg-warning/10" : "bg-default-100"
      }`}
      aria-label={`${badge.name}の詳細を見る`}
    >
      <div
        className={`flex items-center justify-center w-11 h-11 rounded-full ${
          badge.achieved
            ? "bg-warning/20 text-warning"
            : "bg-default-200 text-default-400"
        }`}
      >
        {/* eslint-disable-next-line react-hooks/static-components --
            Icon は描画のたびに作るコンポーネントではなく、iconForKey が返す
            react-icons の実体(モジュールスコープの定数)。型の同一性は保たれるので
            再マウントは起きない。ルールが「render 中に定義された大文字の変数を
            コンポーネントとして描画している」形だけを見て誤検知している。 */}
        <Icon className="w-5 h-5" />
      </div>
      <span
        className={`text-[0.6875rem] font-bold leading-tight ${
          badge.achieved ? "text-default-700" : "text-default-400"
        }`}
      >
        {renderBadgeName(badge.name)}
      </span>
      <div className="w-full h-1 rounded-full bg-default-200 overflow-hidden">
        <div
          className={`h-full rounded-full ${badge.achieved ? "bg-warning" : "bg-primary/60"}`}
          style={{ width: `${badge.achieved ? 100 : progress}%` }}
        />
      </div>
      <span
        className={`text-[0.5625rem] tabular-nums ${
          badge.achieved ? "font-bold text-warning" : "text-default-400"
        }`}
      >
        {badge.achieved
          ? "達成"
          : showCount
            ? `${badge.current_value}/${badge.criteria_value}`
            : " "}
      </span>
    </button>
  );
}

// BadgeTile と同じ構造(アイコン円+テキスト+進捗バー+件数)のプレースホルダー。
// 高さがBadgeTileの実サイズとズレるとロード完了時にガタつくため、内訳を揃えている。
//
// バッジ名の行数はタイル幅で変わりうるので、高さを px で固定すると特定の画面幅でしか
// 合わない。代表的なバッジ名を実タイルと同じ文字サイズ・行間・余白で invisible に置き、
// 折り返しの計算をブラウザに任せて高さを決める。
// nameSample には、その行に並ぶバッジのうち一番背が高くなる名前を渡すこと
// (行の高さは一番背の高いタイルで決まるため)。
export function BadgeTileSkeleton({
  nameSample = "駆け出しユーザー",
}: {
  nameSample?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center gap-1.5 ${BADGE_TILE_PADDING} rounded-xl bg-default-100`}
    >
      <div className="w-11 h-11 rounded-full bg-default-200 animate-pulse" />
      <div className="relative w-full">
        <span
          aria-hidden="true"
          className="invisible block text-center text-[0.6875rem] font-bold leading-tight"
        >
          {renderBadgeName(nameSample)}
        </span>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <div className="w-3/4 h-2.5 rounded-full bg-default-200 animate-pulse" />
          <div className="w-1/2 h-2.5 rounded-full bg-default-200 animate-pulse" />
        </div>
      </div>
      <div className="w-full h-1 rounded-full bg-default-200 animate-pulse" />
      {/* 「達成」/「N/M」(text-[0.5625rem] の行 = 13.5px。px はルート16px時) */}
      <div className="h-[0.84375rem] flex items-center">
        <div className="w-8 h-2 rounded-full bg-default-200 animate-pulse" />
      </div>
    </div>
  );
}

export function BadgeDetailModal({
  badge,
  isOpen,
  onOpenChange,
}: {
  badge: UserBadgeType | null;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}) {
  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} placement="center" size="sm">
      <ModalContent>
        {badge && (
          <>
            <ModalHeader className="flex flex-col items-center gap-2 pt-6 pb-2">
              <div
                className={`flex items-center justify-center w-14 h-14 rounded-full ${
                  badge.achieved
                    ? "bg-warning/20 text-warning"
                    : "bg-default-200 text-default-400"
                }`}
              >
                {(() => {
                  const Icon = badge.achieved ? iconForKey(badge.icon_key) : LuLock;
                  return <Icon className="w-7 h-7" />;
                })()}
              </div>
              <span className="text-base font-black">{badge.name}</span>
            </ModalHeader>
            <ModalBody className="pb-6 pt-0 text-center gap-1">
              <p className="text-sm text-default-600">{badge.description}</p>
              {badge.achieved
                ? badge.achieved_at && (
                    <p className="text-xs text-default-400 mt-1">
                      {formatAchievedAt(badge.achieved_at)}
                    </p>
                  )
                : badge.category !== "onboarding" && (
                    <p className="text-xs text-default-400 mt-1 tabular-nums">
                      現在 {badge.current_value}/{badge.criteria_value}
                    </p>
                  )}
            </ModalBody>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

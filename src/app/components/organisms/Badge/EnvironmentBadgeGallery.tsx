"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  CardBody,
  ModalContent,
  ModalHeader,
  ModalBody,
  useDisclosure,
} from "@heroui/react";
import { LuAward, LuLock, LuChevronDown, LuChevronUp } from "react-icons/lu";

import { Modal } from "@app/components/atoms/AppModal";
import EnvironmentBadgeImage from "@app/components/atoms/EnvironmentBadgeImage";
import FetchErrorBox from "@app/components/molecules/FetchErrorBox";

import EnvironmentBadgeGallerySkeleton, {
  ENVIRONMENT_BADGE_INITIAL_VISIBLE_COUNT,
  renderEnvironmentBadgeTitle,
} from "@app/components/organisms/Badge/Skeleton/EnvironmentBadgeGallerySkeleton";

import { useSeededResource } from "@app/hooks/useSeededResource";
import {
  UserEnvironmentBadgeType,
  UserEnvironmentBadgesResponseType,
} from "@app/types/environment_badge";

async function fetchEnvironmentBadges(
  userId: string,
): Promise<UserEnvironmentBadgesResponseType> {
  const res = await fetch(`/api/users/${userId}/environment_badges`, {
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  return (await res.json()) as UserEnvironmentBadgesResponseType;
}
import { formatAchievedAt } from "@app/components/organisms/Badge/badgeUi";

type Props = {
  userId: string;
  // サーバ描画(dashboardServer)で取った値。あればこれを出し、取りに行かない
  initialBadges?: UserEnvironmentBadgesResponseType;
};

// 対戦環境(environments)ごとに、初めて対戦結果を追加したことを表すバッジパネル。
// badge_definitions/user_badges とは別の独立した仕組み(user_environment_badges)で、
// 閾値ではなく画像で実績を表現するため、BadgeGallery/OnboardingBadgePanelとは別コンポーネントとして
// 独立させている。

// 獲得済みなのに画像が無い(CDN に上がっていない)環境の代わりの表示。
// 未獲得の鍵(灰色の面)と見分けられるよう、獲得済みのタイルと同じ warning 系の色で出す
function BadgeImageFallback({
  className,
  iconClassName,
}: {
  className: string;
  iconClassName: string;
}) {
  return (
    <div
      className={`flex items-center justify-center rounded-lg bg-warning/20 text-warning-600 ${className}`}
    >
      <LuAward className={iconClassName} />
    </div>
  );
}

function EnvironmentBadgeTile({
  badge,
  onSelect,
}: {
  badge: UserEnvironmentBadgeType;
  onSelect: (badge: UserEnvironmentBadgeType) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(badge)}
      className={`flex w-full flex-col items-center gap-1.5 px-1 py-3 rounded-xl text-center transition-transform active:scale-95 ${
        badge.achieved ? "bg-warning/10" : "bg-default-100"
      }`}
      aria-label={`${badge.title}の詳細を見る`}
    >
      <div
        className={`flex items-center justify-center w-11 h-11 ${
          badge.achieved ? "" : "rounded-lg bg-default-200 text-default-400"
        }`}
      >
        {badge.achieved ? (
          <EnvironmentBadgeImage
            alt={badge.title}
            environmentId={badge.environment_id}
            radius="none"
            className="w-11 h-11 object-contain"
            fallback={<BadgeImageFallback className="w-11 h-11" iconClassName="w-6 h-6" />}
          />
        ) : (
          <LuLock className="w-5 h-5" />
        )}
      </div>
      <span
        className={`text-[0.6875rem] font-bold leading-tight ${
          badge.achieved ? "text-default-700" : "text-default-400"
        }`}
      >
        {renderEnvironmentBadgeTitle(badge.title)}
      </span>
    </button>
  );
}

export default function EnvironmentBadgeGallery({ userId, initialBadges }: Props) {
  // 取得に失敗したことを「獲得数 0 / 0」の空表示で覆い隠さないよう、
  // 失敗はエラーとして扱い、この場だけで取り直せるようにする。
  const {
    data,
    loading: isLoading,
    error,
    retry: loadBadges,
  } = useSeededResource(userId, fetchEnvironmentBadges, initialBadges);
  const badges = useMemo(() => (data ? (data.badges ?? []) : null), [data]);
  const [selectedBadge, setSelectedBadge] = useState<UserEnvironmentBadgeType | null>(
    null,
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  /*
   * 閉じたとき、押したボタンを画面の同じ位置に残す。
   *
   * ボタンは一覧の下にあるので、閉じると減った行のぶん(33件で約850px)上へ行き、画面にはずっと下の
   * 内容が残る。減ったぶんだけページも上へ送り、たたんだ一覧がその場に見えるようにする。
   * 描き直したあと、画面に出る前に合わせるので、途中の位置は見えない。
   */
  const toggleRef = useRef<HTMLButtonElement>(null);
  const topBeforeCloseRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const before = topBeforeCloseRef.current;
    topBeforeCloseRef.current = null;
    if (isExpanded || before === null || !toggleRef.current) return;

    const top = toggleRef.current.getBoundingClientRect().top - before;
    if (top !== 0) window.scrollBy({ top, behavior: "instant" });
  }, [isExpanded]);

  function handleToggle() {
    if (isExpanded) {
      topBeforeCloseRef.current = toggleRef.current?.getBoundingClientRect().top ?? null;
    }
    setIsExpanded(!isExpanded);
  }

  function handleSelect(badge: UserEnvironmentBadgeType) {
    setSelectedBadge(badge);
    onOpen();
  }

  if (isLoading) {
    return <EnvironmentBadgeGallerySkeleton />;
  }

  if (error) {
    // 骨格・実体と同じ高さで出す。パネルが縮むと下に続くものがずれる
    return (
      <FetchErrorBox
        sizer={<EnvironmentBadgeGallerySkeleton />}
        message="環境バッジの取得に失敗しました"
        onRetry={loadBadges}
      />
    );
  }

  const achievedCount = badges?.filter((b) => b.achieved).length ?? 0;
  const hasMore = (badges?.length ?? 0) > ENVIRONMENT_BADGE_INITIAL_VISIBLE_COUNT;
  const visibleBadges = isExpanded
    ? (badges ?? [])
    : (badges ?? []).slice(0, ENVIRONMENT_BADGE_INITIAL_VISIBLE_COUNT);

  return (
    <Card>
      <CardBody className="p-3 flex flex-col gap-2">
        <span className="text-xs font-bold text-default-500 shrink-0">
          獲得数 {achievedCount} / {badges?.length ?? 0}
        </span>
        <div className="grid grid-cols-3 gap-2">
          {visibleBadges.map((badge) => (
            <EnvironmentBadgeTile
              key={badge.environment_id}
              badge={badge}
              onSelect={handleSelect}
            />
          ))}
        </div>
        {hasMore && (
          <Button
            ref={toggleRef}
            size="sm"
            variant="light"
            className="text-default-500"
            onPress={handleToggle}
            endContent={isExpanded ? <LuChevronUp /> : <LuChevronDown />}
          >
            {isExpanded ? "閉じる" : `すべて表示 (${badges?.length ?? 0})`}
          </Button>
        )}
      </CardBody>

      <Modal isOpen={isOpen} onOpenChange={onOpenChange} placement="center" size="sm">
        <ModalContent>
          {selectedBadge && (
            <>
              <ModalHeader className="flex flex-col items-center gap-2 pt-6 pb-2">
                <div
                  className={`flex items-center justify-center w-28 h-28 ${
                    selectedBadge.achieved
                      ? ""
                      : "rounded-lg bg-default-200 text-default-400"
                  }`}
                >
                  {selectedBadge.achieved ? (
                    <EnvironmentBadgeImage
                      alt={selectedBadge.title}
                      environmentId={selectedBadge.environment_id}
                      radius="none"
                      className="w-28 h-28 object-contain"
                      fallback={
                        <BadgeImageFallback className="w-28 h-28" iconClassName="w-12 h-12" />
                      }
                    />
                  ) : (
                    <LuLock className="w-12 h-12" />
                  )}
                </div>
                <span className="text-base font-black text-center">
                  {renderEnvironmentBadgeTitle(selectedBadge.title)}
                </span>
              </ModalHeader>
              <ModalBody className="pb-6 pt-0 text-center gap-1">
                <p className="text-sm text-default-600">
                  『{selectedBadge.title}』環境で対戦をした
                </p>
                {selectedBadge.achieved && selectedBadge.achieved_at && (
                  <p className="text-xs text-default-400 mt-1">
                    {formatAchievedAt(selectedBadge.achieved_at)}
                  </p>
                )}
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>
    </Card>
  );
}

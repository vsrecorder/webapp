"use client";

import { useRef, useState } from "react";
import Image from "next/image";

import UserAvatar from "@app/components/atoms/UserAvatar";
import { DropdownTrigger, DropdownMenu, DropdownItem, DropdownSection } from "@heroui/dropdown";

import { addToast, useDisclosure } from "@heroui/react";
import { useRouter } from "next/navigation";
import {
  LuLayoutDashboard,
  LuUser,
  LuMessageCircle,
  LuExternalLink,
  LuLogOut,
  LuChartColumn,
  LuCalendarDays,
  LuSparkles,
  LuCopy,
  LuCheck,
  LuPencilLine,
} from "react-icons/lu";
import { FaXTwitter } from "react-icons/fa6";

import { Dropdown } from "@app/components/atoms/AppDropdown";
import SignOutModal from "@app/components/organisms/Layout/SignOutModal";

import { UserType } from "@app/types/user";
import { UserDesignationType } from "@app/types/designation";
import { useUserAvatar } from "@app/contexts/UserAvatarContext";
import { CUSTOMIZE_QUERY_PARAM } from "@app/components/organisms/Dashboard/DashboardSections";
import { rankForTier, NO_RANK_IMAGE } from "@app/utils/designationRank";

const CONTACT_FORM_URL = "https://forms.gle/pN8vUF9sQMPnZWc5A";
const X_ACCOUNT_URL = "https://x.com/vsrecorder_mobi";

type Props = {
  user: UserType;
  iconUrl: string;
  isDevEnv: boolean;
};

export default function UserMenu({ user, iconUrl, isDevEnv }: Props) {
  const router = useRouter();
  const { avatarUrl, name: changedName } = useUserAvatar();
  // この画面で名前を変えていれば、その名前を出す(contexts/UserAvatarContext)
  const userName = changedName ?? user.name;
  const [rankName, setRankName] = useState<string | null>(null);
  const [rankImage, setRankImage] = useState(NO_RANK_IMAGE);
  const [copied, setCopied] = useState(false);

  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  async function handleCopyUserId() {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopied(true);
      addToast({ title: "ユーザIDをコピーしました", color: "success", timeout: 2000 });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      addToast({ title: "コピーに失敗しました", color: "danger", timeout: 3000 });
    }
  }

  /*
   * ランクはメニューを初めて開いたときに取る。
   *
   * 以前はマウント時に取っていたが、ヘッダーは全ページ共通なので、どのページを開いても
   * ハイドレーション直後に 1 本飛び、そのページ自身の取得と CPU・帯域を取り合っていた
   * (本番ビルド・CPU 4x の実測で、ホームはハイドレーション後に 11 本の API が並び、
   * 最後のパネルが出るまで 5.9 秒)。メニューを開かない閲覧では無駄でもある。
   * 開いた瞬間は「ランク取得中…」が一拍出るが、上流は p50 20ms 台なのですぐ置き換わる。
   */
  //
  // 開くたびに取り直す。ランクは記録・プレイヤーズクラブの連携で動くのに、ヘッダーは画面を移っても
  // 残るので、最初の1回だけだと読み込み直すまで前のランクが出続ける。取り直すあいだは前の値を出す。
  const rankLoading = useRef(false);
  const rankLoaded = useRef(false);

  function loadRank() {
    if (rankLoading.current) return;
    rankLoading.current = true;

    fetch(`/api/users/${user.id}/designation`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: UserDesignationType | null) => {
        const tier = d?.current?.tier;
        const rank = tier != null ? rankForTier(tier) : null;
        // 取れなかったとき(null)は、前に取れた値があればそれを残す
        if (d === null && rankLoaded.current) return;
        rankLoaded.current = d !== null;
        setRankName(rank?.name ?? "ランクなし");
        setRankImage(rank?.image ?? NO_RANK_IMAGE);
      })
      .catch(() => {
        // 失敗しても、前に取れた値があればそれを残す(次に開いたときに取り直す)
        if (!rankLoaded.current) setRankName("ランクなし");
      })
      .finally(() => {
        rankLoading.current = false;
      });
  }

  return (
    <>
      <Dropdown
        // 画面幅いっぱいの大きなメニューなので暗幕を見せる(閉じ始めの層の扱いは AppDropdown)
        backdrop="opaque"
        onOpenChange={(open) => {
          if (open) loadRank();
        }}
        classNames={{
          content:
            "min-w-72 p-1.5 rounded-2xl shadow-xl border border-default-100 dark:border-default-50",
        }}
      >
        <DropdownTrigger>
          {/* 最初の描画から画像を見せる(Avatar は読み込みを確かめるまで透明。atoms/UserAvatar) */}
          <UserAvatar
            size="md"
            src={avatarUrl ?? user.image_url}
            className="cursor-pointer transition-transform hover:scale-105"
            classNames={{ base: "ring-2 ring-white/40" }}
          />
        </DropdownTrigger>
        <DropdownMenu aria-label="ユーザメニュー" variant="flat">
          <DropdownSection aria-label="アカウント" showDivider>
            <DropdownItem
              key="profile-header"
              isReadOnly
              textValue={userName}
              className="cursor-default data-[hover=true]:bg-transparent"
            >
              {/* トレーナー情報のページの名前のカード(organisms/User/UserIdentityCard)と同じ形にする:
                  グラデーションのヘッダーに枠付きのアイコン・名前、その下の面にユーザIDのコピーボタン。
                  影もカードと同じ shadow-md。暗い表示ではメニューの地とパネルが同じ色で影が見えないので濃くする。
                  下に出る影の分だけ下の余白(mb-1)を空ける */}
              <div className="-mx-1 -mt-0.5 mb-1 overflow-hidden rounded-xl shadow-md dark:shadow-black/60">
                <div className="bg-linear-to-br from-primary via-primary to-secondary px-3 pt-3 pb-5 flex items-center gap-3">
                  {/* 最初の描画から画像を見せる(Avatar は読み込みを確かめるまで透明。atoms/UserAvatar) */}
                  <UserAvatar
                    size="md"
                    src={avatarUrl ?? user.image_url}
                    isBordered
                    color="default"
                    className="shrink-0"
                    classNames={{ base: "ring-2 ring-white/40" }}
                  />
                  <div className="min-w-0 flex flex-col gap-1">
                    <span className="text-white font-black text-base leading-tight truncate">
                      {userName}
                    </span>
                    <span className="flex items-center gap-1 text-white/80 text-[0.625rem] font-medium">
                      <Image
                        src={rankImage}
                        alt=""
                        width={14}
                        height={14}
                        unoptimized
                        className="object-contain shrink-0"
                      />
                      {rankName ?? "ランク取得中…"}
                    </span>
                  </div>
                </div>
                <div className="p-2 -mt-2 bg-content1 rounded-t-2xl relative z-10">
                  <button
                    onClick={(e) => {
                      // ドロップダウンを閉じずにコピーする
                      e.stopPropagation();
                      handleCopyUserId();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl bg-default-100 px-3 py-2 cursor-pointer hover:bg-default-200 transition-colors"
                    aria-label="ユーザIDをコピー"
                  >
                    <span className="text-[0.5625rem] font-bold text-default-400 uppercase tracking-widest shrink-0">
                      ユーザID
                    </span>
                    <span className="flex-1 text-left text-xs font-mono text-default-600 break-all whitespace-normal">
                      {user.id}
                    </span>
                    {copied ? (
                      <LuCheck className="w-3.5 h-3.5 shrink-0 text-success" />
                    ) : (
                      <LuCopy className="w-3.5 h-3.5 shrink-0 text-default-400" />
                    )}
                  </button>
                </div>
              </div>
            </DropdownItem>
          </DropdownSection>

          <DropdownSection aria-label="ナビゲーション" showDivider>
            <DropdownItem
              key="profile"
              color="default"
              startContent={<LuUser className="w-4 h-4" />}
              description="通知や連携の設定"
              onPress={() => {
                router.push("/users");
              }}
            >
              トレーナー情報
            </DropdownItem>
            <DropdownItem
              key="calendar"
              color="default"
              startContent={<LuCalendarDays className="w-4 h-4" />}
              description="日ごとの活動を振り返る"
              onPress={() => {
                router.push("/calendar");
              }}
            >
              活動ログのカレンダー
            </DropdownItem>
            <DropdownItem
              key="battle-report"
              color="default"
              startContent={<LuSparkles className="w-4 h-4" />}
              description="週毎・月毎・環境毎の戦績をまとめて見返す"
              onPress={() => {
                router.push("/users/report");
              }}
            >
              バトルレポート
            </DropdownItem>
            <DropdownItem
              key="opponent-decks"
              color="default"
              startContent={<LuPencilLine className="w-4 h-4" />}
              description="相手のデッキの表記ゆれをまとめて直す"
              onPress={() => {
                router.push("/users/opponent_decks");
              }}
            >
              相手のデッキの一括編集
            </DropdownItem>
            <DropdownItem
              key="deck_meta"
              color="default"
              startContent={<LuChartColumn className="w-4 h-4" />}
              description="週次のデッキ使用率・勝率"
              onPress={() => {
                router.push("/deck_meta");
              }}
            >
              対戦環境分析（β機能）
            </DropdownItem>
            <DropdownItem
              key="dashboard-customize"
              color="default"
              startContent={<LuLayoutDashboard className="w-4 h-4" />}
              description="ホームの表示項目や並び順を変更"
              onPress={() => {
                router.push(`/?${CUSTOMIZE_QUERY_PARAM}=1`);
              }}
            >
              ホームの表示設定
            </DropdownItem>
          </DropdownSection>

          <DropdownSection aria-label="サポート">
            <DropdownItem
              key="x-account"
              color="default"
              startContent={<FaXTwitter className="w-4 h-4" />}
              endContent={<LuExternalLink className="w-4 h-4 text-default-300" />}
              description="最新情報やアップデートをお知らせ"
              onPress={() => {
                window.open(X_ACCOUNT_URL, "_blank", "noopener,noreferrer");
              }}
            >
              公式Xアカウント
            </DropdownItem>
            <DropdownItem
              key="contact"
              color="default"
              startContent={<LuMessageCircle className="w-4 h-4" />}
              endContent={<LuExternalLink className="w-4 h-4 text-default-300" />}
              description="不具合の報告など"
              onPress={() => {
                window.open(CONTACT_FORM_URL, "_blank", "noopener,noreferrer");
              }}
            >
              お問い合わせ
            </DropdownItem>
            <DropdownItem
              key="signout"
              className="text-danger"
              color="danger"
              startContent={<LuLogOut className="w-4 h-4" />}
              onPress={onOpen}
            >
              ログアウト
            </DropdownItem>
          </DropdownSection>
        </DropdownMenu>
      </Dropdown>

      <SignOutModal
        iconUrl={iconUrl}
        isDevEnv={isDevEnv}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
      />
    </>
  );
}

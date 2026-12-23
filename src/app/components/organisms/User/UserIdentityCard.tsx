"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardBody, addToast, useDisclosure } from "@heroui/react";
import { LuCopy, LuCheck, LuPencil, LuCalendar } from "react-icons/lu";

import UserAvatar from "@app/components/atoms/UserAvatar";

import UpdateNameModal from "@app/components/organisms/User/Modal/UpdateNameModal";
import FetchError from "@app/components/molecules/FetchError";
import { UserType } from "@app/types/user";
import { formatJoinDate } from "@app/utils/calendar";
import { useSeededResource } from "@app/hooks/useSeededResource";
import { useSyncOnChange } from "@app/hooks/useSyncOnChange";
import { noteServerSnapshot } from "@app/utils/serverSnapshot";

// グラデーションヘッダー。高さはホームのユーザ情報カード(organisms/User/UserProfileCard)の、
// 相棒デッキを出さないときに揃える(相棒デッキはホームだけに出す)。
// ホームは右側の「年月・WIN RATE・勝率」の列(18px + 2px + 17.5px + 2px + 34px = 73.5px。
// Skeleton/UserProfileCardSkeleton の内訳)で高さが決まり、こちらはアイコン(56px)で決まるため、
// そのままだと 17.5px 低くなる。上下の余白(pt-4 + pb-5 = 36px)と合わせた 109.5px を最小の高さにする
// (px はルート16px時。rem で指定して文字の大きさの設定にも追従させる)
const HEADER_CLASS =
  "bg-linear-to-br from-primary via-primary to-secondary px-3 pt-4 pb-5 min-h-[6.84375rem] flex items-center gap-3.5";

async function fetchUser(userId: string): Promise<UserType> {
  const res = await fetch(`/api/users/${userId}`, { cache: "no-store" });

  if (!res.ok) {
    throw new Error("Failed to fetch");
  }

  return res.json();
}

type Props = {
  userId: string;
  // サーバ(ページ)が取って渡した値。取れなかったときは undefined(カードが自分で取る)
  initial?: UserType;
  // それを取った時刻(ミリ秒)。取りたてでなければ、マウント直後に裏で取り直す
  initialFetchedAt?: number | null;
};

export default function UserIdentityCard({ userId, initial, initialFetchedAt = null }: Props) {
  // 取得に失敗したことを名前空欄のカードで覆い隠さないよう、
  // 失敗はエラーとして扱い、この場だけで取り直せるようにする。
  //
  // サーバが渡した値があれば、最初の描画から中身を出す(骨格を挟むと、ページを読み直すたびに
  // カードが一瞬骨格に戻ってちらつく。utils/userPageServer)。
  const { data: user, loading, error, retry: loadUser } = useSeededResource(
    userId,
    fetchUser,
    initial,
  );
  // 骨格は、まだ何も出していないときだけ。裏で取り直している間は、出している中身のままにする
  const isLoading = loading && !user;

  // 渡された値が取りたてでなければ(「戻る」でルータキャッシュの描画結果が使い回されたとき)、
  // マウント直後に1回だけ裏で取り直す。名前を変えたあとに戻ってきても古い名前を出したままにしない
  const revalidated = useRef(false);
  useEffect(() => {
    const fresh = noteServerSnapshot("user_identity", initialFetchedAt);
    if (revalidated.current) return;
    revalidated.current = true;
    if (initial !== undefined && !fresh) loadUser();
  }, [initial, initialFetchedAt, loadUser]);
  const [copied, setCopied] = useState(false);
  // 表示中のプロフィール。取得した内容で始め、編集モーダルの結果(onUpdated)で差し替わる
  const [profile, setProfile] = useState({ name: "", imageUrl: "" });
  useSyncOnChange({ user }, () => {
    if (user) setProfile({ name: user.name, imageUrl: user.image_url });
  });
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(userId);
      setCopied(true);
      addToast({ title: "ユーザIDをコピーしました", color: "success", timeout: 2000 });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      addToast({ title: "コピーに失敗しました", color: "danger", timeout: 3000 });
    }
  }

  if (isLoading) {
    return (
      <Card className="overflow-hidden shadow-md">
        <div className={HEADER_CLASS}>
          <div className="w-14 h-14 rounded-full bg-white/20 animate-pulse shrink-0" />
          {/* 名前(text-base leading-tight = 20px の行) / 利用開始日(text-[0.625rem] = 15px の行)。px はルート16px時 */}
          <div className="flex flex-col gap-1">
            <div className="h-5 flex items-center">
              <div className="w-28 h-3.5 rounded-full bg-white/20 animate-pulse" />
            </div>
            <div className="h-[0.9375rem] flex items-center">
              <div className="w-36 h-2.5 rounded-full bg-white/20 animate-pulse" />
            </div>
          </div>
        </div>
        <CardBody className="p-3 -mt-2 bg-content1 rounded-t-2xl relative z-10">
          {/* ユーザIDのコピーボタン(px-3 py-2 + text-xs の1行 = 32px) */}
          <div className="w-full h-8 rounded-xl bg-default-100 animate-pulse" />
        </CardBody>
      </Card>
    );
  }

  if (error && !user) {
    return <FetchError message="トレーナー情報の取得に失敗しました" onRetry={loadUser} />;
  }

  return (
    <>
      <UpdateNameModal
        userId={userId}
        currentName={profile.name}
        imageUrl={profile.imageUrl}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        onUpdated={setProfile}
      />

      <Card className="overflow-hidden shadow-md">
        {/* グラデーションヘッダー */}
        <div className={HEADER_CLASS}>
          <button onClick={onOpen} className="shrink-0" aria-label="プロフィールを編集">
            {/* 最初の描画から画像を見せる(Avatar は読み込みを確かめるまで透明。atoms/UserAvatar) */}
            <UserAvatar
              src={profile.imageUrl}
              size="lg"
              isBordered
              color="default"
              classNames={{ base: "ring-2 ring-white/40" }}
            />
          </button>
          <div className="min-w-0 overflow-hidden flex flex-col gap-1">
            <button
              onClick={onOpen}
              className="min-w-0 overflow-hidden text-white/60 hover:text-white/90 transition-colors"
              aria-label="プロフィールを編集"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-white font-black text-base leading-tight truncate min-w-0">
                  {profile.name}
                </span>
                <LuPencil className="w-3.5 h-3.5 shrink-0" />
              </div>
            </button>
            {user?.created_at && (
              <span className="flex items-center gap-1 text-white/80 text-[0.625rem] font-medium">
                <LuCalendar className="w-3 h-3 shrink-0" />
                {formatJoinDate(String(user.created_at))}
              </span>
            )}
          </div>
        </div>

        {/* ユーザID */}
        <CardBody className="p-3 -mt-2 bg-content1 rounded-t-2xl relative z-10">
          <button
            onClick={handleCopy}
            className="flex items-center gap-2 w-full px-3 py-2 rounded-xl bg-default-100 hover:bg-default-200 transition-colors"
            aria-label="ユーザIDをコピー"
          >
            <span className="text-[0.5625rem] font-bold text-default-400 uppercase tracking-widest shrink-0">
              ユーザID
            </span>
            <span className="flex-1 text-left text-xs font-mono text-default-600 break-all">
              {userId}
            </span>
            {copied ? (
              <LuCheck className="w-3.5 h-3.5 shrink-0 text-success" />
            ) : (
              <LuCopy className="w-3.5 h-3.5 shrink-0 text-default-400" />
            )}
          </button>
        </CardBody>
      </Card>
    </>
  );
}

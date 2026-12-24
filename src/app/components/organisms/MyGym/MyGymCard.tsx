"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card, CardBody, useDisclosure } from "@heroui/react";
import { LuHouse } from "react-icons/lu";

import PanelHeading from "@app/components/atoms/PanelHeading";
import FetchErrorBox from "@app/components/molecules/FetchErrorBox";
import MyGymEditModal from "@app/components/organisms/MyGym/MyGymEditModal";
import MyGymShopRow from "@app/components/organisms/MyGym/MyGymShopRow";

import { UserGymGetResponseType } from "@app/types/user_gym";
import { useSeededResource } from "@app/hooks/useSeededResource";
import { refreshMyGymsOnHome } from "@app/utils/myGymClient";
import { noteServerSnapshot } from "@app/utils/serverSnapshot";

async function fetchMyGyms(): Promise<UserGymGetResponseType> {
  const res = await fetch("/api/users/my_gyms", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch");

  return res.json();
}

/*
 * ユーザページ(/users)の設定カード。
 *
 * 登録・解除のUIはホームのパネル(MyGymPanel)と同じモーダルを使う。ここは
 * 「今なにが登録されているか」を見せて、そこから編集へ入れるだけに留める。
 * イベント一覧を出さないのは、予定を見る場所はホームに1つあれば足りるため。
 */
// 読み込み中のスケルトン。実カードと同じ「見出し行＋本文＋ボタン」の3段構成で組む。
// 取得に失敗したときの高さの型枠にもする(FetchErrorBox の sizer)。
function MyGymCardSkeleton() {
  return (
    <Card className="shadow-md">
      <CardBody className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <div className="h-4 w-4 shrink-0 animate-pulse rounded-md bg-default-100" />
          <div className="h-2.5 w-24 animate-pulse rounded-full bg-default-100" />
        </div>
        <div className="flex h-4 items-center">
          <div className="h-3 w-40 animate-pulse rounded-full bg-default-100" />
        </div>
        <div className="h-8 w-full animate-pulse rounded-lg bg-default-100" />
      </CardBody>
    </Card>
  );
}

type Props = {
  // サーバ(ページ)が取って渡した一覧。取れなかったときは undefined(カードが自分で取る)
  initial?: UserGymGetResponseType;
  // それを取った時刻(ミリ秒)。取りたてでなければ、マウント直後に裏で取り直す
  initialFetchedAt?: number | null;
};

export default function MyGymCard({ initial, initialFetchedAt = null }: Props) {
  /*
   * Myジムの一覧と上限。登録・解除の後は load(retry)で取り直す。
   *
   * 失敗しても、一度取得できていればその内容を保つ(登録・解除後の再取得が
   * 失敗しただけで、開いている編集モーダルまで消さないため)。初回から
   * 取得できていない場合だけ、下で再取得のカードに切り替わる。
   * 取得できていないと上限(limit)が初期値の0のままで、編集モーダルの
   * isFull(userGyms.length >= limit)が 0 >= 0 で成立してしまう。登録ボタンが全て無効になり
   * 「登録できるのは0件までです(0/0)」と出て、再読み込みするまで1件も登録できなくなる。
   * 登録済みの一覧も空に見えるので、空状態として見せること自体が誤りになる。
   * 取得できるまでは編集へ入れない。
   */
  //
  // サーバが渡した一覧があれば、最初の描画から中身を出す(骨格を挟むと、ページを読み直すたびに
  // カードが一瞬骨格に戻ってちらつく。utils/userPageServer)。
  const { data, loading, error, retry: load } = useSeededResource(
    "my_gyms",
    fetchMyGyms,
    initial,
  );

  // 渡された一覧が取りたてでなければ(「戻る」でルータキャッシュの描画結果が使い回されたとき)、
  // マウント直後に1回だけ裏で取り直す。取り直している間も、出している一覧のままにする
  const revalidated = useRef(false);
  useEffect(() => {
    const fresh = noteServerSnapshot("my_gyms", initialFetchedAt);
    if (revalidated.current) return;
    revalidated.current = true;
    if (initial !== undefined && !fresh) load();
  }, [initial, initialFetchedAt, load]);
  const userGyms = data?.user_gyms ?? [];
  const limit = data?.limit ?? 0;
  // 一度でも取得できたか
  const isLoaded = data !== null;
  // 一度も取得できていないうちに失敗したか(再取得のカードに切り替える)
  const [hasFailed, setHasFailed] = useState(false);
  if (error && !isLoaded && !hasFailed) setHasFailed(true);
  // 初回の読み込み中(失敗後の再取得は再取得のカードのボタン側でローディング表示にする)
  const isLoading = loading && !isLoaded && !hasFailed;
  const isRetrying = loading && hasFailed;
  const { isOpen, onOpen, onOpenChange } = useDisclosure();

  // 登録・解除のあと。このカードの一覧を取り直し、ホームのパネルに残る古い一覧も捨てる
  const handleChanged = () => {
    load();
    refreshMyGymsOnHome();
  };

  if (isLoading) {
    return <MyGymCardSkeleton />;
  }

  if (!isLoaded) {
    // 骨格・実カードと同じ高さで出す(縮むと下に続くカードがずれる)
    return (
      <FetchErrorBox
        sizer={<MyGymCardSkeleton />}
        message="Myジムの取得に失敗しました"
        onRetry={load}
        isRetrying={isRetrying}
        variant="row"
      />
    );
  }

  return (
    <>
      <Card className="shadow-md">
        <CardBody className="flex flex-col gap-3 p-4">
          <PanelHeading icon={LuHouse}>Myジム</PanelHeading>

          {userGyms.length === 0 ? (
            <span className="text-xs text-default-500">まだ登録されていません</span>
          ) : (
            <div className="flex flex-col gap-1.5">
              {userGyms.map((userGym) => (
                <MyGymShopRow key={userGym.shop.id} shop={userGym.shop} />
              ))}
            </div>
          )}

          <Button
            size="sm"
            variant="flat"
            color="primary"
            className="w-full font-bold"
            onPress={onOpen}
          >
            {userGyms.length === 0 ? "Myジムを登録する" : "Myジムを編集する"}
          </Button>
        </CardBody>
      </Card>

      <MyGymEditModal
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        userGyms={userGyms}
        limit={limit}
        onChanged={handleChanged}
      />
    </>
  );
}
